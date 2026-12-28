    // ==========================================
    // [Gemini API 키 관리 및 공용 호출 함수]
    // ==========================================
    function openAiKeyModal() {
        const modal = document.getElementById('ai-key-modal');
        const input = document.getElementById('gemini-api-key-input');
        if (input) input.value = geminiApiKey || localStorage.getItem('gemini_api_key') || '';
        if (modal) modal.style.display = 'flex';
    }

    function closeAiKeyModal() {
        const modal = document.getElementById('ai-key-modal');
        if (modal) modal.style.display = 'none';
    }

    async function saveAiKey() {
        const input = document.getElementById('gemini-api-key-input');
        const val = input ? input.value.trim() : '';
        if (!val) {
            alert("Gemini API 키를 입력해주세요.");
            return;
        }
        geminiApiKey = val;
        localStorage.setItem('gemini_api_key', val);
        try {
            if (currentUserUid) {
                await getCol("가계부설정").doc("aiConfig").set({ apiKey: val }, { merge: true });
            }
            alert("✅ Gemini API 키가 저장되었습니다!");
            closeAiKeyModal();
        } catch (e) {
            alert("✅ 이 기기에 API 키가 저장되었습니다.");
            closeAiKeyModal();
        }
    }

    async function clearAiKey() {
        if (!confirm("저장된 Gemini API 키를 삭제하시겠습니까?")) return;
        geminiApiKey = '';
        localStorage.removeItem('gemini_api_key');
        const input = document.getElementById('gemini-api-key-input');
        if (input) input.value = '';
        try {
            if (currentUserUid) {
                await getCol("가계부설정").doc("aiConfig").delete();
            }
        } catch (e) {}
        alert("API 키가 삭제되었습니다.");
        closeAiKeyModal();
    }

    function ensureGeminiApiKey() {
        const key = geminiApiKey || localStorage.getItem('gemini_api_key') || '';
        if (!key) {
            alert("✨ AI 기능을 사용하려면 먼저 Gemini API 키를 등록해주세요.");
            openAiKeyModal();
            return null;
        }
        geminiApiKey = key;
        return key;
    }

    async function callGeminiAPI(parts, jsonMode = false) {
        const apiKey = ensureGeminiApiKey();
        if (!apiKey) throw new Error("API_KEY_MISSING");

        const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`;
        const body = {
            contents: [{ parts: parts }],
            generationConfig: jsonMode
                ? { responseMimeType: "application/json", temperature: 0.2 }
                : { temperature: 0.45 }
        };

        const res = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body)
        });

        const data = await res.json();
        if (!res.ok) {
            const msg = data?.error?.message || `HTTP ${res.status}`;
            throw new Error(msg);
        }

        const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        if (!rawText) throw new Error("AI 응답이 비어 있습니다.");

        if (jsonMode) {
            const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
            return JSON.parse(cleaned);
        }
        return rawText.trim();
    }

    // ==========================================
    // [1번 기능] 캡처 AI입력 (가계부 폼 5개 세로 배치 · 순차 자동입력 · 개별/일괄 저장)
    // ==========================================
    const CAPTURE_ROW_COUNT = 5;

    function buildCaptureAssetOptionsHtml(selectedId = '') {
        const sortedAssets = getSortedDropdownAssets();
        let html = `<option value="">선택 안 함 (기록만)</option>`;
        sortedAssets.forEach(asset => {
            const prefix = asset.owner === 'husband' ? '[남편] ' : (asset.owner === 'wife' ? '[아내] ' : '[공동] ');
            const sel = asset.id === selectedId ? ' selected' : '';
            html += `<option value="${asset.id}"${sel}>${prefix}${asset.name} (${Number(asset.amount).toLocaleString()}원)</option>`;
        });
        return html;
    }

    function refreshCaptureAssetSelects() {
        const bulkSel = document.getElementById('ai-cap-bulk-asset');
        if (bulkSel) {
            const prevBulk = bulkSel.value;
            bulkSel.innerHTML = buildCaptureAssetOptionsHtml(prevBulk);
        }
        for (let i = 0; i < CAPTURE_ROW_COUNT; i++) {
            const rowSel = document.getElementById(`ai-cap-asset-${i}`);
            if (rowSel) {
                const prevVal = rowSel.value;
                rowSel.innerHTML = buildCaptureAssetOptionsHtml(prevVal);
            }
        }
    }

    if (typeof updateAssetDropdowns === 'function') {
        const _origUpdateAssetDropdowns = updateAssetDropdowns;
        updateAssetDropdowns = function() {
            _origUpdateAssetDropdowns.apply(this, arguments);
            refreshCaptureAssetSelects();
        };
    }

    function applyBulkCaptureAsset() {
        const bulkVal = document.getElementById('ai-cap-bulk-asset')?.value || '';
        for (let i = 0; i < CAPTURE_ROW_COUNT; i++) {
            const rowSel = document.getElementById(`ai-cap-asset-${i}`);
            if (rowSel) rowSel.value = bulkVal;
        }
        alert(bulkVal ? "✅ 1~5번 항목의 연결 자산이 모두 동일하게 지정되었습니다." : "✅ 1~5번 항목의 연결 자산 선택이 해제되었습니다.");
    }

    function initAiCaptureRows() {
        const container = document.getElementById('ai-capture-rows-container');
        if (!container) return;
        const todayStr = formatLocalDate(new Date());
        container.innerHTML = '';

        for (let i = 0; i < CAPTURE_ROW_COUNT; i++) {
            const card = document.createElement('div');
            card.id = `ai-cap-card-${i}`;
            card.className = 'section-card';
            card.style.marginBottom = '0';
            card.innerHTML = `
                <div class="card-title-row" style="margin-bottom: 10px; padding-bottom: 8px; border-bottom: 1px solid #f2f4f6;">
                    <div style="display: flex; align-items: center; gap: 6px;">
                        <span style="background: #1565c0; color: #ffffff; font-size: 11.5px; font-weight: 800; padding: 2px 9px; border-radius: 99px;">목록 ${i + 1}</span>
                        <span id="ai-cap-saved-badge-${i}" style="display: none; background: #e8f5e9; color: #2e7d32; font-size: 11px; font-weight: 700; padding: 2px 7px; border-radius: 6px;">✔ 저장완료</span>
                    </div>
                    <button type="button" onclick="clearSingleCaptureRow(${i})" style="width: auto; margin: 0; padding: 4px 9px; background: #f2f4f6; color: #6b7684; font-size: 11.5px; border-radius: 7px;">비우기</button>
                </div>

                <input type="hidden" id="ai-cap-type-${i}" value="expense">

                <!-- 1행: 날짜 + 연결 자산 -->
                <div class="form-row">
                    <div>
                        <label>📅 날짜</label>
                        <input type="date" id="ai-cap-date-${i}" value="${todayStr}">
                    </div>
                    <div>
                        <label style="color: #1b5e20;">🔗 연결 자산</label>
                        <select id="ai-cap-asset-${i}"></select>
                    </div>
                </div>

                <!-- 2행: 결제처 + 금액 -->
                <div class="form-row">
                    <div>
                        <label>🏪 결제처</label>
                        <input type="text" id="ai-cap-merchant-${i}" placeholder="예: 네이버페이, 월급">
                    </div>
                    <div>
                        <label>💰 금액</label>
                        <input type="number" id="ai-cap-amount-${i}" placeholder="예: 25000">
                    </div>
                </div>

                <div id="ai-cap-hint-${i}" style="font-size: 12px; color: #2e7d32; margin-top: -6px; margin-bottom: 10px; display: none; font-weight: 600;"></div>

                <!-- 3행: 항목 -->
                <div class="form-group" style="margin-bottom: 14px;">
                    <label>🏷️ 항목</label>
                    <input type="text" id="ai-cap-category-${i}" placeholder="예: 식비, 주유비, 월급 등">
                </div>

                <!-- 4행: 지출 입력 / 수입 입력 버튼 -->
                <div style="display: flex; gap: 8px;">
                    <button type="button" id="ai-cap-exp-btn-${i}" onclick="saveSingleCapturedItem(${i}, 'expense')" style="flex: 1; background-color: #f04452; margin-top: 0;">➖ 지출 입력</button>
                    <button type="button" id="ai-cap-inc-btn-${i}" onclick="saveSingleCapturedItem(${i}, 'income')" style="flex: 1; background-color: #3182f6; margin-top: 0;">➕ 수입 입력</button>
                </div>
            `;
            container.appendChild(card);
        }
        refreshCaptureAssetSelects();
    }

    function highlightCaptureRecommendedBtn(idx, type) {
        const expBtn = document.getElementById(`ai-cap-exp-btn-${idx}`);
        const incBtn = document.getElementById(`ai-cap-inc-btn-${idx}`);
        if (!expBtn || !incBtn) return;

        if (type === 'income') {
            incBtn.style.boxShadow = '0 0 0 3px rgba(49, 130, 246, 0.35)';
            expBtn.style.boxShadow = 'none';
        } else if (type === 'expense') {
            expBtn.style.boxShadow = '0 0 0 3px rgba(240, 68, 82, 0.35)';
            incBtn.style.boxShadow = 'none';
        } else {
            expBtn.style.boxShadow = 'none';
            incBtn.style.boxShadow = 'none';
        }
    }

    function clearSingleCaptureRow(idx) {
        const todayStr = formatLocalDate(new Date());
        document.getElementById(`ai-cap-type-${idx}`).value = 'expense';
        document.getElementById(`ai-cap-date-${idx}`).value = todayStr;
        document.getElementById(`ai-cap-asset-${idx}`).value = '';
        document.getElementById(`ai-cap-merchant-${idx}`).value = '';
        document.getElementById(`ai-cap-amount-${idx}`).value = '';
        document.getElementById(`ai-cap-category-${idx}`).value = '';
        const hintEl = document.getElementById(`ai-cap-hint-${idx}`);
        if (hintEl) hintEl.style.display = 'none';
        highlightCaptureRecommendedBtn(idx, null);
    }

    function resetAllCaptureRows() {
        for (let i = 0; i < CAPTURE_ROW_COUNT; i++) {
            clearSingleCaptureRow(i);
            const badge = document.getElementById(`ai-cap-saved-badge-${i}`);
            if (badge) badge.style.display = 'none';
        }
        const msgBox = document.getElementById('ai-capture-status-msg');
        if (msgBox) msgBox.style.display = 'none';
    }

    initAiCaptureRows();

    function triggerReceiptUpload() {
        if (!ensureGeminiApiKey()) return;
        const fileInput = document.getElementById('ai-receipt-input');
        if (fileInput) {
            fileInput.value = '';
            fileInput.click();
        }
    }

    function resizeImageToBase64(file, maxDim = 1400) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                const img = new Image();
                img.onload = () => {
                    let w = img.width;
                    let h = img.height;
                    if (w > maxDim || h > maxDim) {
                        if (w > h) { h = Math.round((h * maxDim) / w); w = maxDim; }
                        else { w = Math.round((w * maxDim) / h); h = maxDim; }
                    }
                    const canvas = document.createElement('canvas');
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, w, h);
                    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
                    resolve({
                        mimeType: 'image/jpeg',
                        base64: dataUrl.split(',')[1]
                    });
                };
                img.onerror = reject;
                img.src = e.target.result;
            };
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
    }

    async function handleReceiptUpload(event) {
        const file = event.target.files && event.target.files[0];
        if (!file) return;

        const btn = document.getElementById('ai-receipt-btn');
        const origHtml = btn ? btn.innerHTML : '';
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<span>⏳ 캡처 내역 최대 5건 분석 중...</span>';
        }

        try {
            const imgData = await resizeImageToBase64(file);
            const todayStr = formatLocalDate(new Date());
            const existingCats = getAllUniqueValues('category', 25);
            const assetList = allAssets.map(a => ({
                id: a.id,
                owner: a.owner === 'husband' ? '남편' : (a.owner === 'wife' ? '아내' : '공동'),
                name: a.name,
                type: a.type
            }));

            const prompt = `당신은 한국 가계부 영수증 및 은행·카드 거래내역 캡처 분석 AI입니다.
첨부된 이미지에 있는 거래 내역을 위에서부터 순서대로 읽어 **최대 5건**까지 추출하세요.
(영수증 1장이면 1건, 은행 입출금 내역이나 카드 승인 목록 캡처면 화면에 보이는 거래 내역을 최대 5건까지 순서대로 배열로 반환)

- 오늘 날짜: ${todayStr}
- 기존 사용 항목 목록: ${JSON.stringify(existingCats)}
- 등록된 사용자 자산(계좌/카드) 목록: ${JSON.stringify(assetList)}

추출 규칙:
1. 이미지 상단(예: 수협, 신한, 농협, 토스, 카카오뱅크, 현대카드 등)에 계좌/카드명이 보이면, 등록된 사용자 자산 목록 중 가장 일치하는 자산 id를 detectedAssetId와 각 항목의 matchedAssetId에 넣으세요.
2. 입금(+)/취소환불이면 "income", 출금(-)/결제면 "expense"로 정확히 구분하세요.
3. 결제처/적요는 핵심 상호명이나 거래처만 간결하게 추출하세요.

반환 JSON 스키마:
{
  "detectedAssetId": "이미지 상단 계좌/카드명과 일치하는 자산 id (없으면 '')",
  "transactions": [
    {
      "type": "expense 또는 income",
      "date": "YYYY-MM-DD (연도가 없으면 ${todayStr.slice(0, 4)}년 기준, 날짜가 없으면 ${todayStr})",
      "merchant": "결제처 또는 거래 적요",
      "amount": 숫자만 (원 단위 정수, 부호/쉼표 제외),
      "category": "기존 사용 항목 중 가장 어울리는 것 1개, 없으면 식비/카페/쇼핑/생활/교통/주유/의료/공과금/통신비/교육/급여/이체/기타 중 선택",
      "matchedAssetId": "일치하는 자산 id (없으면 detectedAssetId 또는 '')"
    }
  ]
}`;

            const result = await callGeminiAPI([
                { text: prompt },
                { inlineData: { mimeType: imgData.mimeType, data: imgData.base64 } }
            ], true);

            resetAllCaptureRows();

            const items = Array.isArray(result.transactions) ? result.transactions.slice(0, CAPTURE_ROW_COUNT) : [];
            const defaultAssetId = (result.detectedAssetId && allAssets.some(a => a.id === result.detectedAssetId))
                ? result.detectedAssetId
                : '';

            if (defaultAssetId) {
                const bulkSel = document.getElementById('ai-cap-bulk-asset');
                if (bulkSel) bulkSel.value = defaultAssetId;
            }

            items.forEach((tx, idx) => {
                const isIncome = tx.type === 'income';
                const txType = isIncome ? 'income' : 'expense';
                const assetId = (tx.matchedAssetId && allAssets.some(a => a.id === tx.matchedAssetId))
                    ? tx.matchedAssetId
                    : defaultAssetId;

                document.getElementById(`ai-cap-type-${idx}`).value = txType;
                document.getElementById(`ai-cap-date-${idx}`).value = tx.date || todayStr;
                document.getElementById(`ai-cap-asset-${idx}`).value = assetId;
                document.getElementById(`ai-cap-merchant-${idx}`).value = tx.merchant || '';
                document.getElementById(`ai-cap-amount-${idx}`).value = Number(tx.amount) || '';
                document.getElementById(`ai-cap-category-${idx}`).value = tx.category || '';

                const hintEl = document.getElementById(`ai-cap-hint-${idx}`);
                if (hintEl) {
                    hintEl.innerText = isIncome
                        ? "✨ AI가 캡처 내용을 자동 입력했습니다 (수입 추천). 내용 확인 후 입력 버튼을 눌러주세요!"
                        : "✨ AI가 캡처 내용을 자동 입력했습니다 (지출 추천). 내용 확인 후 입력 버튼을 눌러주세요!";
                    hintEl.style.color = isIncome ? "#1565c0" : "#2e7d32";
                    hintEl.style.display = "block";
                }
                highlightCaptureRecommendedBtn(idx, txType);
            });

            const statusMsg = document.getElementById('ai-capture-status-msg');
            if (statusMsg) {
                statusMsg.innerText = items.length > 0
                    ? `✨ 총 ${items.length}건이 목록 1~${items.length}번에 차례대로 입력되었습니다. 각 항목의 [지출 입력] / [수입 입력]을 누르거나 하단 전체 저장을 눌러주세요.`
                    : "⚠️ 이미지에서 거래 내역을 찾지 못했습니다. 다른 캡처 사진으로 다시 시도해주세요.";
                statusMsg.style.display = 'block';
            }
        } catch (err) {
            if (err.message !== "API_KEY_MISSING") {
                alert("캡처 분석 실패: " + err.message);
            }
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = origHtml;
            }
        }
    }

    async function saveSingleCapturedItem(idx, type) {
        const date = document.getElementById(`ai-cap-date-${idx}`).value || formatLocalDate(new Date());
        const linkedAssetId = document.getElementById(`ai-cap-asset-${idx}`).value;
        const merchant = document.getElementById(`ai-cap-merchant-${idx}`).value.trim();
        const amountNum = Number(document.getElementById(`ai-cap-amount-${idx}`).value);
        const category = document.getElementById(`ai-cap-category-${idx}`).value.trim() || '기타';

        if (!merchant || !amountNum || amountNum <= 0) {
            alert(`목록 ${idx + 1}번의 결제처와 금액을 입력해주세요!`);
            return;
        }

        const expBtn = document.getElementById(`ai-cap-exp-btn-${idx}`);
        const incBtn = document.getElementById(`ai-cap-inc-btn-${idx}`);
        if (expBtn) expBtn.disabled = true;
        if (incBtn) incBtn.disabled = true;

        try {
            if (linkedAssetId && allAssets.some(a => a.id === linkedAssetId)) {
                const delta = type === 'income' ? amountNum : -amountNum;
                await getCol("가계부자산목록").doc(linkedAssetId).update({
                    amount: firebase.firestore.FieldValue.increment(delta)
                });
            }

            await getCol("가계부결제내역").add({
                date: date,
                merchant: merchant,
                amount: amountNum,
                category: category,
                type: type,
                linkedAssetId: linkedAssetId || '',
                timestamp: firebase.firestore.FieldValue.serverTimestamp()
            });

            clearSingleCaptureRow(idx);
            const badge = document.getElementById(`ai-cap-saved-badge-${idx}`);
            if (badge) badge.style.display = 'inline-block';

            const typeLabel = type === 'income' ? '수입' : '지출';
            alert(`✅ [목록 ${idx + 1}] ${merchant} ${amountNum.toLocaleString()}원 (${typeLabel}) 저장 완료!`);
        } catch (error) {
            alert(`목록 ${idx + 1} 저장 실패: ` + error.message);
        } finally {
            if (expBtn) expBtn.disabled = false;
            if (incBtn) incBtn.disabled = false;
        }
    }

    async function saveAllCapturedItems() {
        const itemsToSave = [];
        for (let i = 0; i < CAPTURE_ROW_COUNT; i++) {
            const merchant = document.getElementById(`ai-cap-merchant-${i}`).value.trim();
            const amountNum = Number(document.getElementById(`ai-cap-amount-${i}`).value);
            if (!merchant && !amountNum) continue;

            if (!merchant || !amountNum || amountNum <= 0) {
                alert(`목록 ${i + 1}번의 결제처와 금액을 모두 정확히 입력해주세요.`);
                return;
            }
            itemsToSave.push({
                idx: i,
                type: document.getElementById(`ai-cap-type-${i}`).value === 'income' ? 'income' : 'expense',
                date: document.getElementById(`ai-cap-date-${i}`).value || formatLocalDate(new Date()),
                linkedAssetId: document.getElementById(`ai-cap-asset-${i}`).value || '',
                merchant: merchant,
                amount: amountNum,
                category: document.getElementById(`ai-cap-category-${i}`).value.trim() || '기타'
            });
        }

        if (itemsToSave.length === 0) {
            alert("저장할 입력 내역이 없습니다.");
            return;
        }

        const saveBtn = document.getElementById('ai-capture-save-all-btn');
        if (saveBtn) {
            saveBtn.disabled = true;
            saveBtn.innerText = `⏳ ${itemsToSave.length}건 일괄 저장 중...`;
        }

        try {
            for (const item of itemsToSave) {
                if (item.linkedAssetId && allAssets.some(a => a.id === item.linkedAssetId)) {
                    const delta = item.type === 'income' ? item.amount : -item.amount;
                    await getCol("가계부자산목록").doc(item.linkedAssetId).update({
                        amount: firebase.firestore.FieldValue.increment(delta)
                    });
                }

                await getCol("가계부결제내역").add({
                    date: item.date,
                    merchant: item.merchant,
                    amount: item.amount,
                    category: item.category,
                    type: item.type,
                    linkedAssetId: item.linkedAssetId,
                    timestamp: firebase.firestore.FieldValue.serverTimestamp()
                });

                clearSingleCaptureRow(item.idx);
                const badge = document.getElementById(`ai-cap-saved-badge-${item.idx}`);
                if (badge) badge.style.display = 'inline-block';
            }

            alert(`✅ 총 ${itemsToSave.length}건의 캡처 내역이 가계부에 모두 등록되었습니다!`);
        } catch (error) {
            alert("일괄 저장 중 오류 발생: " + error.message);
        } finally {
            if (saveBtn) {
                saveBtn.disabled = false;
                saveBtn.innerText = '✅ 채워진 내역 전체 한꺼번에 저장';
            }
        }
    }
    // ==========================================
    // [3번 기능] AI 월간 소비 패턴 분석 & 예산 코칭
    // ==========================================
    async function runAiMonthlyBriefing() {
        if (!ensureGeminiApiKey()) return;

        const btn = document.getElementById('ai-briefing-btn');
        const resultBox = document.getElementById('ai-briefing-result');
        const filterMonth = document.getElementById('filter-month').value || formatLocalDate(new Date()).slice(0, 7);

        const [yStr, mStr] = filterMonth.split('-');
        const y = Number(yStr);
        const m = Number(mStr);
        const prevDate = new Date(y, m - 2, 1);
        const prevMonth = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;

        const curItems = allPayments.filter(p => p.date && p.date.startsWith(filterMonth) && p.type !== 'transfer');
        const prevItems = allPayments.filter(p => p.date && p.date.startsWith(prevMonth) && p.type !== 'transfer');

        if (curItems.length === 0) {
            alert(`${filterMonth}에 분석할 수입·지출 내역이 없습니다.`);
            return;
        }

        const summarize = (items) => {
            let income = 0, expense = 0;
            const catExpense = {};
            const merchantExpense = {};
            items.forEach(p => {
                const amt = Number(p.amount) || 0;
                const cat = p.category || '기타';
                if (p.type === 'income') income += amt;
                else {
                    expense += amt;
                    catExpense[cat] = (catExpense[cat] || 0) + amt;
                    if (p.merchant) merchantExpense[p.merchant] = (merchantExpense[p.merchant] || 0) + amt;
                }
            });
            const topMerchants = Object.entries(merchantExpense)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 5)
                .map(([name, sum]) => `${name}(${sum.toLocaleString()}원)`);
            return { income, expense, catExpense, topMerchants };
        };

        const curStats = summarize(curItems);
        const prevStats = summarize(prevItems);
        const todayStr = formatLocalDate(new Date());
        const daysInMonth = new Date(y, m, 0).getDate();
        const isCurrentMonth = todayStr.startsWith(filterMonth);
        const elapsedDays = isCurrentMonth ? Number(todayStr.slice(8, 10)) : daysInMonth;

        if (btn) { btn.disabled = true; btn.innerText = '분석 중...'; }
        resultBox.style.display = 'block';
        resultBox.innerText = '⏳ 이번 달과 지난 달 소비 데이터를 분석하고 있습니다...';

        try {
            const prompt = `당신은 다정하고 현실적인 한국 가정의 재무 코치입니다. 아래 가계부 통계를 바탕으로 간결하고 실용적인 월간 소비 브리핑을 작성해주세요.

- 분석 대상 월: ${filterMonth} (총 ${daysInMonth}일 중 ${elapsedDays}일 경과)
- 설정된 월 목표 예산: ${monthlyBudget > 0 ? monthlyBudget.toLocaleString() + '원' : '미설정'}
- 이번 달(${filterMonth}) 요약: 수입 ${curStats.income.toLocaleString()}원, 지출 ${curStats.expense.toLocaleString()}원
- 이번 달 항목별 지출: ${JSON.stringify(curStats.catExpense)}
- 이번 달 지출 상위 결제처: ${curStats.topMerchants.join(', ') || '없음'}
- 지난 달(${prevMonth}) 요약: 수입 ${prevStats.income.toLocaleString()}원, 지출 ${prevStats.expense.toLocaleString()}원
- 지난 달 항목별 지출: ${JSON.stringify(prevStats.catExpense)}

작성 규칙:
1. 인사말 없이 바로 핵심부터 3가지 소제목(📊 소비 총평, 🔍 전월 대비 눈에 띄는 변화, 💡 남은 기간 예산 방어 팁)으로 정리하세요.
2. 목표 예산이 설정되어 있다면 현재 일평균 지출 속도 기준 월말 예상 지출액과 예산 초과 여부를 계산해 알려주세요.
3. 전체 길이는 스마트폰 화면에서 한눈에 읽히도록 8~11줄 이내로 간결하게 작성하세요.`;

            const briefingText = await callGeminiAPI([{ text: prompt }], false);
            resultBox.innerText = briefingText;
        } catch (error) {
            if (error.message === "API_KEY_MISSING") {
                resultBox.style.display = 'none';
            } else {
                resultBox.innerText = '❌ 분석 실패: ' + error.message;
            }
        } finally {
            if (btn) { btn.disabled = false; btn.innerText = '리포트 생성'; }
        }
    }
