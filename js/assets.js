    // ==========================================
    // [고정 이체 원클릭 저장 / 실행 / 삭제 (별칭 지원)]
    // ==========================================
    async function saveFixedTransfer() {
        const fromId = document.getElementById('transfer-from').value;
        const toId = document.getElementById('transfer-to').value;
        const amount = Number(document.getElementById('transfer-amount').value);
        const memo = document.getElementById('transfer-memo').value.trim();

        if (!fromId || !toId) {
            alert("고정 이체로 저장할 출금 자산과 입금 자산을 먼저 선택해주세요!");
            return;
        }
        if (fromId === toId) {
            alert("출금 자산과 입금 자산은 서로 다르게 선택해주세요.");
            return;
        }
        if (!amount || amount <= 0) {
            alert("고정 이체로 저장할 이체 금액을 입력해주세요!");
            return;
        }

        const fromAsset = allAssets.find(a => a.id === fromId);
        const toAsset = allAssets.find(a => a.id === toId);
        const defaultAlias = memo || (fromAsset && toAsset ? `${fromAsset.name} ➔ ${toAsset.name}` : '고정이체');

        const aliasInput = prompt("고정 이체 버튼에 표시할 별칭을 입력하세요:\n(예: 남편 용돈, 적금 자동이체, 카드대금 납부)", defaultAlias);
        if (aliasInput === null) return;
        const alias = aliasInput.trim() || defaultAlias;

        try {
            await getCol("가계부고정이체").add({
                alias: alias,
                fromId: fromId,
                toId: toId,
                amount: amount,
                memo: memo,
                timestamp: Date.now()
            });
            alert(`📌 [${alias}] (${amount.toLocaleString()}원) 항목이 고정 이체 버튼으로 저장되었습니다!`);
        } catch (error) {
            alert("고정 이체 저장 실패: " + error.message);
        }
    }

    function renderFixedTransfers() {
        const container = document.getElementById('fixed-transfers-container');
        if (!container) return;
        container.innerHTML = '';

        if (fixedTransfers.length === 0) {
            container.innerHTML = '<span style="font-size: 12px; color: #5c9ce6;">저장된 고정 이체가 없습니다. 아래 입력 후 [⭐ 현재 입력내용 고정이체로 저장]을 눌러보세요.</span>';
            return;
        }

        fixedTransfers.forEach(item => {
            const fromAsset = allAssets.find(a => a.id === item.fromId);
            const toAsset = allAssets.find(a => a.id === item.toId);
            const displayAlias = item.alias || item.memo || (fromAsset && toAsset ? `${fromAsset.name} ➔ ${toAsset.name}` : '고정이체');
            const tooltip = (fromAsset && toAsset) ? `${fromAsset.name} ➔ ${toAsset.name}` : '연결 자산 정보';

           const chip = document.createElement('div');
            chip.className = 'sortable-chip';
            chip.dataset.id = item.id;
            chip.title = tooltip;
            chip.style = "background: #ffffff; color: #0d47a1; padding: 6px 11px; border-radius: 20px; font-size: 12px; cursor: pointer; display: flex; align-items: center; gap: 6px; border: 1px solid #64b5f6; box-shadow: 0 1px 2px rgba(0,0,0,0.05);";
            chip.innerHTML = `
                <span class="drag-handle" onclick="event.stopPropagation()" style="font-size: 13px; padding-right: 2px;">⋮⋮</span>
                <span onclick="applyFixedTransfer('${item.id}')" style="font-weight: bold; display: flex; align-items: center; gap: 3px;">
                    📌 ${displayAlias} · ${Number(item.amount).toLocaleString()}원
                </span>
                <span onclick="deleteFixedTransfer('${item.id}')" style="color: #d32f2f; font-weight: bold; padding-left: 5px; border-left: 1px solid #bbdefb;">✕</span>
            `;
            container.appendChild(chip);
        });
        initChipSortable('fixed-transfers-container', '가계부고정이체', fixedTransfers);
    }

    async function applyFixedTransfer(id) {
        const item = fixedTransfers.find(t => t.id === id);
        if (!item) return;

        const fromAsset = allAssets.find(a => a.id === item.fromId);
        const toAsset = allAssets.find(a => a.id === item.toId);
        if (!fromAsset || !toAsset) {
            alert("연결된 출금 또는 입금 자산이 삭제되어 이체를 실행할 수 없습니다.");
            return;
        }

        const targetDate = document.getElementById('transfer-date').value || formatLocalDate(new Date());
        const amountNum = Number(item.amount);
        const displayAlias = item.alias || `${fromAsset.name} ➔ ${toAsset.name}`;

        if (!confirm(`📌 [${displayAlias}] ${amountNum.toLocaleString()}원\n출금: ${fromAsset.name} ➔ 입금: ${toAsset.name}${item.memo ? '\n메모: ' + item.memo : ''}\n\n선택된 날짜(${targetDate})로 즉시 이체를 실행할까요?`)) {
            return;
        }

        try {
            await getCol("가계부자산목록").doc(fromAsset.id).update({ amount: fromAsset.amount - amountNum });
            await getCol("가계부자산목록").doc(toAsset.id).update({ amount: toAsset.amount + amountNum });

            const fromPrefix = fromAsset.owner === 'husband' ? '남편' : (fromAsset.owner === 'wife' ? '아내' : '공동');
            const toPrefix = toAsset.owner === 'husband' ? '남편' : (toAsset.owner === 'wife' ? '아내' : '공동');

            await getCol("가계부결제내역").add({
                date: targetDate, merchant: `[${fromPrefix}]${fromAsset.name} ➔ [${toPrefix}]${toAsset.name}`, amount: amountNum, category: "자산이체", type: 'transfer', fromAssetId: fromAsset.id, toAssetId: toAsset.id, memo: item.memo || '', timestamp: firebase.firestore.FieldValue.serverTimestamp()
            });
            alert(`✅ '${displayAlias}' 이체가 완료되었습니다!`);
        } catch (error) {
            alert("고정 이체 실행 실패: " + error.message);
        }
    }

    async function deleteFixedTransfer(id) {
        if (confirm("이 고정 이체 버튼을 삭제하시겠습니까?")) {
            await getCol("가계부고정이체").doc(id).delete();
        }
    }

    // ==========================================
    // [카드&은행별 입출금 내역 로직]
    // ==========================================
    function selectHistoryAsset(assetId) {
        selectedHistoryAssetId = assetId;
        renderAssetHistorySection();
    }

    function setHistoryDatePreset(preset) {
        const startEl = document.getElementById('history-start-date');
        const endEl = document.getElementById('history-end-date');
        if (!startEl || !endEl) return;

        const now = new Date();
        if (preset === 'thisMonth') {
            startEl.value = formatLocalDate(new Date(now.getFullYear(), now.getMonth(), 1));
            endEl.value = formatLocalDate(new Date(now.getFullYear(), now.getMonth() + 1, 0));
        } else if (preset === 'threeMonths') {
            startEl.value = formatLocalDate(new Date(now.getFullYear(), now.getMonth() - 2, 1));
            endEl.value = formatLocalDate(now);
        } else {
            startEl.value = '';
            endEl.value = '';
        }
        renderAssetHistorySection();
    }

    function renderAssetHistorySection() {
        const selectorBox = document.getElementById('history-asset-selector');
        const summaryBox = document.getElementById('history-asset-summary');
        const listBox = document.getElementById('history-transaction-list');
        if (!selectorBox || !summaryBox || !listBox) return;

        if (allAssets.length === 0) {
            selectorBox.innerHTML = '<div style="grid-column: span 2; text-align: center; color: #888; padding: 20px; background: #fafafa; border-radius: 8px;">등록된 은행 또는 카드가 없습니다. [🏦 자산] 탭에서 먼저 등록해 주세요.</div>';
            summaryBox.innerHTML = '';
            listBox.innerHTML = '';
            return;
        }

        // 선택된 자산 유효성 확인 및 기본값 자동 선택
        const historyAssets = [...allAssets].sort((a, b) => {
            const hA = (a.historyOrder !== undefined && a.historyOrder !== null) ? Number(a.historyOrder) : Number.MAX_SAFE_INTEGER;
            const hB = (b.historyOrder !== undefined && b.historyOrder !== null) ? Number(b.historyOrder) : Number.MAX_SAFE_INTEGER;
            if (hA !== hB) return hA - hB;
            const oA = (a.order !== undefined && a.order !== null) ? Number(a.order) : Number.MAX_SAFE_INTEGER;
            const oB = (b.order !== undefined && b.order !== null) ? Number(b.order) : Number.MAX_SAFE_INTEGER;
            if (oA !== oB) return oA - oB;
            return b.timestamp - a.timestamp;
        });

        if (!selectedHistoryAssetId || !historyAssets.find(a => a.id === selectedHistoryAssetId)) {
            selectedHistoryAssetId = historyAssets[0].id;
        }

        selectorBox.innerHTML = '';
        historyAssets.forEach(asset => {
            const isSelected = asset.id === selectedHistoryAssetId;
            let typeIcon = '🏦';
            if (asset.type === 'invest') typeIcon = '📈';
            else if (asset.type === 'credit') typeIcon = '💳';

            const amtColor = asset.amount < 0 ? '#d32f2f' : (asset.type === 'credit' ? '#d32f2f' : '#2e7d32');
            const card = document.createElement('div');
            card.className = 'asset-select-card' + (isSelected ? ' active' : '');
            card.dataset.id = asset.id;
            card.onclick = () => selectHistoryAsset(asset.id);
            card.innerHTML = `
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; font-size: 12px;">
                    <div style="display: flex; align-items: center;">
                        ${getOwnerBadgeHTML(asset.owner)}
                        <span style="color: #666;">${typeIcon}</span>
                    </div>
                    <span class="drag-handle" onclick="event.stopPropagation()" title="드래그하여 위치 이동" style="padding: 0 2px;">⋮⋮</span>
                </div>
                <div style="font-weight: bold; font-size: 14px; color: #222; margin-bottom: 3px; word-break: keep-all;">${asset.name}</div>
                <div style="font-size: 13px; font-weight: bold; color: ${amtColor};">${Number(asset.amount).toLocaleString()}원</div>
            `;
            selectorBox.appendChild(card);
        });

        if (typeof Sortable !== 'undefined') {
            if (window.historyAssetSortable) window.historyAssetSortable.destroy();
            window.historyAssetSortable = new Sortable(selectorBox, {
                animation: 180,
                handle: '.drag-handle',
                ghostClass: 'sortable-ghost',
                chosenClass: 'sortable-chosen',
                onEnd: async function () {
                    const batch = db.batch();
                    let hasChanges = false;
                    const cards = selectorBox.querySelectorAll('.asset-select-card');
                    cards.forEach((card, index) => {
                        const assetId = card.dataset.id;
                        const existing = allAssets.find(a => a.id === assetId);
                        if (existing && existing.historyOrder !== index) {
                            batch.update(getCol("가계부자산목록").doc(assetId), { historyOrder: index });
                            hasChanges = true;
                        }
                    });
                    if (hasChanges) {
                        try {
                            await batch.commit();
                        } catch (error) {
                            alert("계좌 순서 저장 중 오류가 발생했습니다: " + error.message);
                        }
                    }
                }
            });
        }

        // 2. 선택된 자산의 입출금 내역 필터링
        const selectedAsset = allAssets.find(a => a.id === selectedHistoryAssetId);
        const startDate = document.getElementById('history-start-date').value;
        const endDate = document.getElementById('history-end-date').value;
        const keyword = document.getElementById('history-search').value.trim().toLowerCase();

        let totalIn = 0;
        let totalOut = 0;
        const matchedItems = [];

        allPayments.forEach(data => {
            // 해당 자산과 연관된 거래인지 판별 (일반 연결자산 OR 이체 출금/입금 자산)
            let direction = null; // 'in' | 'out'
            let badgeText = '';

            if (data.type === 'transfer') {
                if (data.toAssetId === selectedHistoryAssetId) {
                    direction = 'in';
                    badgeText = '이체입금';
                } else if (data.fromAssetId === selectedHistoryAssetId) {
                    direction = 'out';
                    badgeText = '이체출금';
                }
            } else if (data.linkedAssetId === selectedHistoryAssetId) {
                if (data.type === 'income') {
                    direction = 'in';
                    badgeText = '입금(수입)';
                } else {
                    direction = 'out';
                    badgeText = '출금(지출)';
                }
            }

            if (!direction) return;

            // 날짜 필터
            if (startDate && data.date < startDate) return;
            if (endDate && data.date > endDate) return;

            // 검색어 필터
            const catName = data.category || '기타';
            if (keyword !== '') {
                const mText = (data.merchant || '').toLowerCase();
                const cText = catName.toLowerCase();
                const memoText = (data.memo || '').toLowerCase();
                if (!mText.includes(keyword) && !cText.includes(keyword) && !memoText.includes(keyword)) return;
            }

            const amt = Number(data.amount) || 0;
            if (direction === 'in') totalIn += amt;
            else totalOut += amt;

            matchedItems.push({ data, direction, badgeText, amt, catName });
        });

        // 3. 요약 박스 렌더링
        const netAmt = totalIn - totalOut;
        const netColor = netAmt >= 0 ? '#1565c0' : '#d32f2f';
        const netSign = netAmt > 0 ? '+' : '';
        const periodLabel = (startDate || endDate) ? `${startDate || '처음'} ~ ${endDate || '현재'}` : '전체 기간';

        summaryBox.innerHTML = `
            <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px dashed #a5d6a7; padding-bottom: 8px; margin-bottom: 10px;">
                <div style="font-size: 15px; font-weight: bold; color: #1b5e20; display: flex; align-items: center;">
                    ${getOwnerBadgeHTML(selectedAsset.owner)}${selectedAsset.name}
                </div>
                <div style="font-size: 13px; color: #555;">현재 잔액: <strong style="color: #1b5e20;">${Number(selectedAsset.amount).toLocaleString()}원</strong></div>
            </div>
            <div style="font-size: 12px; color: #666; margin-bottom: 10px;">조회 기준: ${periodLabel} (총 ${matchedItems.length}건)</div>
            <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; text-align: center;">
                <div style="background: white; padding: 10px 6px; border-radius: 6px; border: 1px solid #bbdefb;">
                    <div style="font-size: 11px; color: #666; margin-bottom: 4px;">➕ 입금 합계</div>
                    <div style="font-size: 14px; font-weight: bold; color: #1976d2; word-break: break-all;">+${totalIn.toLocaleString()}원</div>
                </div>
                <div style="background: white; padding: 10px 6px; border-radius: 6px; border: 1px solid #ffcdd2;">
                    <div style="font-size: 11px; color: #666; margin-bottom: 4px;">➖ 출금 합계</div>
                    <div style="font-size: 14px; font-weight: bold; color: #d32f2f; word-break: break-all;">-${totalOut.toLocaleString()}원</div>
                </div>
                <div style="background: white; padding: 10px 6px; border-radius: 6px; border: 1px solid #c8e6c9;">
                    <div style="font-size: 11px; color: #666; margin-bottom: 4px;">📊 기간 순변동</div>
                    <div style="font-size: 14px; font-weight: bold; color: ${netColor}; word-break: break-all;">${netSign}${netAmt.toLocaleString()}원</div>
                </div>
            </div>
        `;

        // 4. 내역 리스트 렌더링 (거래 시점별 잔액 계산 포함)
        const balanceMap = buildAssetBalanceMap(selectedHistoryAssetId);
        matchedItems.sort((a, b) => {
            const dateDiff = (b.data.date || '').localeCompare(a.data.date || '');
            if (dateDiff !== 0) return dateDiff;
            return getPaymentTimeMs(b.data) - getPaymentTimeMs(a.data);
        });

        listBox.innerHTML = '';
        if (matchedItems.length === 0) {
            listBox.innerHTML = '<div style="text-align: center; color: #888; padding: 30px 10px; font-size: 14px; background: #fafafa; border-radius: 8px;">해당 조건에 맞는 입출금 내역이 없습니다.</div>';
            return;
        }

        matchedItems.forEach(({ data, direction, badgeText, amt, catName }) => {
            const isIn = direction === 'in';
            const amountStr = isIn
                ? `<strong style="color: #1976d2; font-size: 15px;">+${amt.toLocaleString()}원</strong>`
                : `<strong style="color: #191f28; font-size: 15px;">-${amt.toLocaleString()}원</strong>`;
            const badgeStyle = isIn
                ? 'background: #e3f2fd; color: #1976d2;'
                : 'background: #ffebee; color: #d32f2f;';
            const postBal = balanceMap[data.id];
            const balanceHtml = postBal !== undefined
                ? `<div style="font-size: 12px; color: #6b7684; margin-top: 2px;">잔액 ${Number(postBal).toLocaleString()}원</div>`
                : '';

            const memoHtml = data.memo ? `<div style="font-size: 0.85em; color: #757575; margin-top: 4px;">📝 메모: ${data.memo}</div>` : '';

            const itemDiv = document.createElement('div');
            itemDiv.style = "padding: 12px; border-bottom: 1px solid #e0e0e0; margin-bottom: 8px; background: #fafafa; border-radius: 8px; display: flex; justify-content: space-between; align-items: center; gap: 10px;";
            itemDiv.innerHTML = `
                <div style="flex: 1; min-width: 0;">
                    <div style="font-size: 0.85em; color: #888; margin-bottom: 4px;">
                        ${data.date} <span style="${badgeStyle} padding: 2px 6px; border-radius: 4px; font-size: 11px; margin-left: 5px; font-weight: bold;">${badgeText}</span>
                    </div>
                    <div style="font-size: 1.05em; margin-bottom: 3px;"><strong>${data.merchant}</strong></div>
                    <div style="font-size: 0.88em; color: #666;">[항목] ${catName}</div>
                    ${memoHtml}
                </div>
                <div style="text-align: right; flex-shrink: 0;">
                    ${amountStr}
                    ${balanceHtml}
                </div>
                <div style="display: flex; gap: 5px; flex-direction: column; flex-shrink: 0;">
                    ${data.type !== 'transfer' ? `<button onclick="editFromHistory('${data.id}')" style="width: auto; padding: 6px 12px; background-color: #f57c00; font-size: 12px; margin-top: 0; color: white; border: none; border-radius: 4px;">수정</button>` : ''}
                    <button onclick="deletePaymentItem('${data.id}')" style="width: auto; padding: 6px 12px; background-color: #d32f2f; font-size: 12px; margin-top: 0; color: white; border: none; border-radius: 4px;">삭제</button>
                </div>
            `;
            listBox.appendChild(itemDiv);
        });
    }

    function editFromHistory(id) {
        showSection('ledger');
        editDataById(id);
    }

    async function saveFavoriteRoute() {
        const fromId = document.getElementById('transfer-from').value; const toId = document.getElementById('transfer-to').value; const memo = document.getElementById('transfer-memo').value;
        if(!fromId || !toId) { alert("출금/입금 자산을 선택해주세요!"); return; }
        if(fromId === toId) { alert("서로 다른 자산을 선택해주세요."); return; }
        try {
            await getCol("가계부이체구간").add({ fromId: fromId, toId: toId, memo: memo || '', timestamp: Date.now() });
            alert("⭐ 자주 쓰는 이체 구간으로 저장되었습니다!");
        } catch (error) { alert("구간 저장 실패: " + error.message); }
    }

    function renderFavoriteRoutes() {
        const container = document.getElementById('favorite-routes-container');
        if(!container) return;
        container.innerHTML = '';
        if(favoriteRoutes.length === 0) {
            container.innerHTML = '<span style="font-size: 12px; color: #999;">저장된 구간이 없습니다. 아래에서 자산을 선택하고 구간을 저장해보세요.</span>';
            return;
        }
        favoriteRoutes.forEach(route => {
            const fromAsset = allAssets.find(a => a.id === route.fromId); const toAsset = allAssets.find(a => a.id === route.toId);
            if(!fromAsset || !toAsset) return; 
            const fromBadge = getOwnerBadgeHTML(fromAsset.owner); const toBadge = getOwnerBadgeHTML(toAsset.owner);
            const btn = document.createElement('div');
            btn.className = 'sortable-chip';
            btn.dataset.id = route.id;
            btn.style = "background: #e3f2fd; color: #1565c0; padding: 6px 12px; border-radius: 20px; font-size: 12px; cursor: pointer; display: flex; align-items: center; gap: 6px; border: 1px solid #90caf9;";
            btn.innerHTML = `<span class="drag-handle" onclick="event.stopPropagation()" style="font-size: 13px; padding-right: 2px;">⋮⋮</span>
                             <span onclick="applyRoute('${route.fromId}', '${route.toId}', '${route.memo}')" style="font-weight: bold; display: flex; align-items: center;">⭐ ${fromBadge}${fromAsset.name} ➔ ${toBadge}${toAsset.name}</span>
                             <span onclick="deleteRoute('${route.id}')" style="color: #d32f2f; font-weight: bold; padding-left: 5px; border-left: 1px solid #90caf9;">✕</span>`;
            container.appendChild(btn);
        });
        initChipSortable('favorite-routes-container', '가계부이체구간', favoriteRoutes);
    }

    function applyRoute(fromId, toId, memo) {
        setCustomAssetSelect('transfer-from', fromId); setCustomAssetSelect('transfer-to', toId); document.getElementById('transfer-memo').value = memo;
    }
    
    async function deleteRoute(id) {
        if(confirm("이 즐겨찾기 구간을 삭제하시겠습니까?")) await getCol("가계부이체구간").doc(id).delete();
    }

    async function transferAsset() {
        const fromId = document.getElementById('transfer-from').value; const toId = document.getElementById('transfer-to').value;
        const amountStr = document.getElementById('transfer-amount').value; const memoStr = document.getElementById('transfer-memo').value; const amount = Number(amountStr);

        if(!fromId || !toId || !amountStr) { alert("자산 및 금액을 입력해주세요!"); return; }
        if(fromId === toId) { alert("서로 다르게 선택해주세요."); return; }
        if(amount <= 0) { alert("금액은 0원보다 커야 합니다."); return; }

        const fromAsset = allAssets.find(a => a.id === fromId); const toAsset = allAssets.find(a => a.id === toId);
        try {
            await getCol("가계부자산목록").doc(fromId).update({ amount: fromAsset.amount - amount });
            await getCol("가계부자산목록").doc(toId).update({ amount: toAsset.amount + amount });
            const fromPrefix = fromAsset.owner === 'husband' ? '남편' : (fromAsset.owner === 'wife' ? '아내' : '공동');
            const toPrefix = toAsset.owner === 'husband' ? '남편' : (toAsset.owner === 'wife' ? '아내' : '공동');

            await getCol("가계부결제내역").add({
                date: document.getElementById('date').value, merchant: `[${fromPrefix}]${fromAsset.name} ➔ [${toPrefix}]${toAsset.name}`, amount: amount, category: "자산이체", type: 'transfer', fromAssetId: fromId, toAssetId: toId, memo: memoStr, timestamp: firebase.firestore.FieldValue.serverTimestamp()
            });
            alert(`✅ 이체 내역이 저장되었습니다!`);
            document.getElementById('transfer-amount').value = ''; setCustomAssetSelect('transfer-from', ''); setCustomAssetSelect('transfer-to', ''); document.getElementById('transfer-memo').value = '';
        } catch (error) { alert("이체 중 오류 발생: " + error.message); }
    }

    // ==========================================
    // [자산] 관련 코드
    // ==========================================
    function editAssetData(id, owner, type, name, amount) {
        editingAssetId = id; document.getElementById('asset-owner').value = owner || 'common'; document.getElementById('asset-type').value = type; document.getElementById('asset-name').value = name; document.getElementById('asset-amount').value = amount;
        document.getElementById('saveAssetBtn').innerText = "수정 완료하기"; document.getElementById('saveAssetBtn').style.backgroundColor = "#f57c00"; document.getElementById('cancelAssetEditBtn').style.display = "block"; window.scrollTo(0, 0);
    }
    function cancelAssetEdit() {
        editingAssetId = null; document.getElementById('saveAssetBtn').innerText = "자산 추가하기"; document.getElementById('saveAssetBtn').style.backgroundColor = "#1b5e20"; document.getElementById('cancelAssetEditBtn').style.display = "none";
        document.getElementById('asset-owner').value = 'husband'; document.getElementById('asset-name').value = ''; document.getElementById('asset-amount').value = '';
    }
    async function saveAssetData() {
        const owner = document.getElementById('asset-owner').value; const type = document.getElementById('asset-type').value; const name = document.getElementById('asset-name').value; const amount = document.getElementById('asset-amount').value;
        if(!name || !amount) { alert("자산명과 금액을 적어주세요!"); return; }
        try {
            if (editingAssetId) { await getCol("가계부자산목록").doc(editingAssetId).update({ owner: owner, type: type, name: name, amount: Number(amount) }); alert("자산이 수정되었습니다!"); cancelAssetEdit(); } 
            else {
                const nextOrder = allAssets.filter(a => a.owner === owner).length;
                await getCol("가계부자산목록").add({ owner: owner, type: type, name: name, amount: Number(amount), isFavorite: false, order: nextOrder, timestamp: Date.now() });
                alert("새로운 자산이 추가되었습니다!"); document.getElementById('asset-name').value = ''; document.getElementById('asset-amount').value = '';
            }
        } catch (error) { alert("자산 저장 실패! " + error.message); }
    }
    async function deleteAssetData(id) { if (confirm("이 자산을 삭제하시겠습니까?")) { await getCol("가계부자산목록").doc(id).delete(); } }
    async function toggleFavorite(id, currentStatus) { try { await getCol("가계부자산목록").doc(id).update({ isFavorite: !currentStatus }); } catch(error) { alert("즐겨찾기 설정 오류"); } }

    function getOwnerBadgeHTML(owner) {
        if(owner === 'husband') return `<span class="owner-badge-husband">남편</span>`; if(owner === 'wife') return `<span class="owner-badge-wife">아내</span>`; return `<span class="owner-badge-common">공동</span>`;
    }

    let chipSortables = {};
    function initChipSortable(containerId, collectionName, dataArray) {
        const el = document.getElementById(containerId);
        if (!el || typeof Sortable === 'undefined' || dataArray.length === 0) return;
        if (chipSortables[containerId]) chipSortables[containerId].destroy();

        chipSortables[containerId] = new Sortable(el, {
            animation: 180,
            handle: '.drag-handle',
            ghostClass: 'sortable-ghost',
            onEnd: async function () {
                const batch = db.batch();
                let hasChanges = false;
                const chips = el.querySelectorAll('.sortable-chip');
                chips.forEach((chip, index) => {
                    const id = chip.dataset.id;
                    const existing = dataArray.find(x => x.id === id);
                    if (existing && existing.order !== index) {
                        batch.update(getCol(collectionName).doc(id), { order: index });
                        hasChanges = true;
                    }
                });
                if (hasChanges) {
                    try { await batch.commit(); } catch (e) { alert("순서 저장 실패: " + e.message); }
                }
            }
        });
    }

    const customDropdownConfig = {
        'linked-asset': '선택 안 함 (기록만)',
        'transfer-from': '출금 자산 선택',
        'transfer-to': '입금 자산 선택'
    };
    let customDropdownSortables = {};

    function getSortedDropdownAssets() {
        return [...allAssets].sort((a, b) => {
            const dA = (a.dropdownOrder !== undefined && a.dropdownOrder !== null) ? Number(a.dropdownOrder) : Number.MAX_SAFE_INTEGER;
            const dB = (b.dropdownOrder !== undefined && b.dropdownOrder !== null) ? Number(b.dropdownOrder) : Number.MAX_SAFE_INTEGER;
            if (dA !== dB) return dA - dB;
            if (a.isFavorite !== b.isFavorite) return a.isFavorite ? -1 : 1;
            const oA = (a.order !== undefined && a.order !== null) ? Number(a.order) : Number.MAX_SAFE_INTEGER;
            const oB = (b.order !== undefined && b.order !== null) ? Number(b.order) : Number.MAX_SAFE_INTEGER;
            if (oA !== oB) return oA - oB;
            return b.timestamp - a.timestamp;
        });
    }

    function setCustomAssetSelect(selectId, assetId) {
        const hiddenInput = document.getElementById(selectId);
        const labelEl = document.getElementById('label-' + selectId);
        const menuEl = document.getElementById('menu-' + selectId);
        if (!hiddenInput || !labelEl) return;

        const targetAsset = assetId ? allAssets.find(a => a.id === assetId) : null;
        if (targetAsset) {
            hiddenInput.value = targetAsset.id;
            const prefix = targetAsset.owner === 'husband' ? '[남편] ' : (targetAsset.owner === 'wife' ? '[아내] ' : '[공동] ');
            labelEl.innerText = `${prefix}${targetAsset.name} (${Number(targetAsset.amount).toLocaleString()}원)`;
            labelEl.classList.remove('placeholder');
        } else {
            hiddenInput.value = '';
            labelEl.innerText = customDropdownConfig[selectId] || '선택하세요';
            labelEl.classList.add('placeholder');
        }

        if (menuEl) {
            menuEl.querySelectorAll('.custom-asset-option').forEach(opt => {
                opt.classList.toggle('selected', opt.dataset.id === hiddenInput.value);
            });
            menuEl.style.display = 'none';
        }
    }

    function toggleCustomAssetDropdown(selectId) {
        const targetMenu = document.getElementById('menu-' + selectId);
        if (!targetMenu) return;
        const isCurrentlyOpen = targetMenu.style.display === 'block';

        Object.keys(customDropdownConfig).forEach(id => {
            const m = document.getElementById('menu-' + id);
            if (m) m.style.display = 'none';
        });

        if (!isCurrentlyOpen) {
            targetMenu.style.display = 'block';
        }
    }

    document.addEventListener('click', (e) => {
        Object.keys(customDropdownConfig).forEach(id => {
            const wrap = document.getElementById('wrap-' + id);
            const menu = document.getElementById('menu-' + id);
            if (wrap && menu && !wrap.contains(e.target)) {
                menu.style.display = 'none';
            }
        });
    });

    function updateAssetDropdowns() {
        const sortedAssets = getSortedDropdownAssets();

        Object.entries(customDropdownConfig).forEach(([selectId, emptyText]) => {
            const hiddenInput = document.getElementById(selectId);
            const menuEl = document.getElementById('menu-' + selectId);
            if (!hiddenInput || !menuEl) return;

            const wasOpen = menuEl.style.display === 'block';
            const currentVal = hiddenInput.value;

            menuEl.innerHTML = `<div class="custom-asset-menu-header">⋮⋮ 손잡이를 드래그하여 목록 순서 변경</div>`;

            const noneItem = document.createElement('div');
            noneItem.className = 'custom-asset-none';
            noneItem.innerText = emptyText;
            noneItem.onclick = () => {
                if (selectId === 'linked-asset') {
                    lastSelectedLinkedAssetId = '';
                    localStorage.removeItem(LAST_LINKED_ASSET_KEY);
                }
                setCustomAssetSelect(selectId, '');
            };
            menuEl.appendChild(noneItem);

            const listContainer = document.createElement('div');
            sortedAssets.forEach(asset => {
                const opt = document.createElement('div');
                opt.className = 'custom-asset-option' + (asset.id === currentVal ? ' selected' : '');
                opt.dataset.id = asset.id;

                const amtColor = asset.amount < 0 ? '#d32f2f' : (asset.type === 'credit' ? '#d32f2f' : '#2e7d32');
                const favStar = asset.isFavorite ? '⭐ ' : '';

                opt.innerHTML = `
                    <div style="display: flex; align-items: center; gap: 4px; overflow: hidden;">
                        <span class="drag-handle" onclick="event.stopPropagation()" title="드래그하여 순서 변경">⋮⋮</span>
                        ${getOwnerBadgeHTML(asset.owner)}
                        <span style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${favStar}${asset.name}</span>
                    </div>
                    <span style="font-size: 12px; font-weight: 700; color: ${amtColor}; white-space: nowrap;">${Number(asset.amount).toLocaleString()}원</span>
                `;
                opt.onclick = () => {
                    if (selectId === 'linked-asset') {
                        lastSelectedLinkedAssetId = asset.id;
                        localStorage.setItem(LAST_LINKED_ASSET_KEY, asset.id);
                    }
                    setCustomAssetSelect(selectId, asset.id);
                };
                listContainer.appendChild(opt);
            });
            menuEl.appendChild(listContainer);

            // 현재 선택된 값의 표시 이름(잔액 등) 최신화
            const preferredVal = (selectId === 'linked-asset' && !editingId)
                ? (currentVal || lastSelectedLinkedAssetId)
                : currentVal;
            const validVal = (preferredVal && allAssets.find(a => a.id === preferredVal)) ? preferredVal : '';
            if (selectId === 'linked-asset' && isAssetsLoaded && lastSelectedLinkedAssetId && !allAssets.find(a => a.id === lastSelectedLinkedAssetId)) {
                lastSelectedLinkedAssetId = '';
                localStorage.removeItem(LAST_LINKED_ASSET_KEY);
            }
            setCustomAssetSelect(selectId, validVal);
            if (wasOpen) menuEl.style.display = 'block';

            if (typeof Sortable !== 'undefined') {
                if (customDropdownSortables[selectId]) customDropdownSortables[selectId].destroy();
                customDropdownSortables[selectId] = new Sortable(listContainer, {
                    animation: 180,
                    handle: '.drag-handle',
                    ghostClass: 'sortable-ghost',
                    onEnd: async function () {
                        const batch = db.batch();
                        let hasChanges = false;
                        const items = listContainer.querySelectorAll('.custom-asset-option');
                        items.forEach((itemEl, index) => {
                            const assetId = itemEl.dataset.id;
                            const existing = allAssets.find(a => a.id === assetId);
                            if (existing && existing.dropdownOrder !== index) {
                                batch.update(getCol("가계부자산목록").doc(assetId), { dropdownOrder: index });
                                hasChanges = true;
                            }
                        });
                        if (hasChanges) {
                            try {
                                await batch.commit();
                            } catch (error) {
                                alert("목록 순서 저장 중 오류가 발생했습니다: " + error.message);
                            }
                        }
                    }
                });
            }
        });
    }

    let assetSortables = [];

    function initAssetDragAndDrop() {
        assetSortables.forEach(s => s.destroy());
        assetSortables = [];

        const containers = [
            { el: document.getElementById('asset-list-husband'), owner: 'husband' },
            { el: document.getElementById('asset-list-wife'), owner: 'wife' },
            { el: document.getElementById('asset-list-common'), owner: 'common' }
        ];

        containers.forEach(({ el }) => {
            if (!el || typeof Sortable === 'undefined') return;
            const sortable = new Sortable(el, {
                group: 'assets-group',
                animation: 180,
                handle: '.drag-handle',
                ghostClass: 'sortable-ghost',
                chosenClass: 'sortable-chosen',
                filter: '.empty-asset-msg',
                onEnd: async function () {
                    const batch = db.batch();
                    let hasChanges = false;

                    containers.forEach(({ el: listEl, owner: targetOwner }) => {
                        if (!listEl) return;
                        const cards = listEl.querySelectorAll('.asset-card-item');
                        cards.forEach((card, index) => {
                            const assetId = card.dataset.id;
                            const existing = allAssets.find(a => a.id === assetId);
                            if (existing && (existing.order !== index || existing.owner !== targetOwner)) {
                                const ref = getCol("가계부자산목록").doc(assetId);
                                batch.update(ref, { order: index, owner: targetOwner });
                                hasChanges = true;
                            }
                        });
                    });

                    if (hasChanges) {
                        try {
                            await batch.commit();
                        } catch (error) {
                            alert("순서 저장 중 오류가 발생했습니다: " + error.message);
                        }
                    }
                }
            });
            assetSortables.push(sortable);
        });
    }

    function renderAssetScreen(bankTotal, investTotal, creditTotal, husbandTotal, wifeTotal, commonTotal) {
        const assetSummary = document.getElementById("asset-summary"); 
        const listHusband = document.getElementById("asset-list-husband"); const listWife = document.getElementById("asset-list-wife"); const listCommon = document.getElementById("asset-list-common");
        if (!assetSummary || !listHusband) return;
        
        listHusband.innerHTML = ""; listWife.innerHTML = ""; listCommon.innerHTML = "";

        allAssets.forEach((data) => {
            let typeEmoji = '🏦 은행'; if (data.type === 'invest') typeEmoji = '📈 투자'; else if (data.type === 'credit') typeEmoji = '💳 신용카드';
            const amountColor = data.amount < 0 ? '#d32f2f' : (data.type === 'credit' ? '#d32f2f' : '#2e7d32');
            
            const listItem = document.createElement("div"); 
            listItem.className = "asset-card-item";
            listItem.dataset.id = data.id;
            listItem.style = "padding: 10px; border-bottom: 1px solid #e0e0e0; margin-bottom: 8px; background: white; border-radius: 6px; box-shadow: 0 1px 3px rgba(0,0,0,0.05); display: flex; flex-direction: column; gap: 8px;";
            listItem.innerHTML = `
                <div style="display: flex; justify-content: space-between; align-items: flex-start;">
                    <div style="display: flex; align-items: flex-start; gap: 4px;">
                        <span class="drag-handle" title="드래그하여 위치 이동">⋮⋮</span>
                        <div>
                            <div style="font-size: 0.8em; color: #888; margin-bottom: 2px;">[${typeEmoji}]</div>
                            <div style="font-size: 1em; margin-bottom: 2px;"><strong>${data.name}</strong></div>
                            <div style="font-size: 0.95em; font-weight: bold; color: ${amountColor};">${data.amount.toLocaleString()}원</div>
                        </div>
                    </div>
                    <button onclick="toggleFavorite('${data.id}', ${data.isFavorite})" style="width: auto; padding: 4px 8px; background-color: ${data.isFavorite ? '#ffb300' : 'transparent'}; font-size: 11px; margin-top: 0; color: ${data.isFavorite ? 'white' : '#bdbdbd'}; border: 1px solid ${data.isFavorite ? '#ffb300' : '#e0e0e0'}; border-radius: 4px; cursor: pointer;">${data.isFavorite ? '⭐ 해제' : '☆ 즐겨찾기'}</button>
                </div>
                <div style="display: flex; gap: 5px; width: 100%;">
                    <button onclick="editAssetData('${data.id}', '${data.owner}', '${data.type}', \`${data.name}\`, ${data.amount})" style="padding: 5px; background-color: #f57c00; font-size: 11px; color: white; border: none; border-radius: 4px; flex: 1;">수정</button>
                    <button onclick="deleteAssetData('${data.id}')" style="padding: 5px; background-color: #d32f2f; font-size: 11px; color: white; border: none; border-radius: 4px; flex: 1;">삭제</button>
                </div>
            `;
            if(data.owner === 'husband') listHusband.appendChild(listItem); else if(data.owner === 'wife') listWife.appendChild(listItem); else listCommon.appendChild(listItem);
        });

        if(listHusband.innerHTML === "") listHusband.innerHTML = "<div class='empty-asset-msg' style='text-align:center; color:#999; font-size:12px; padding:10px;'>자산이 없습니다.</div>";
        if(listWife.innerHTML === "") listWife.innerHTML = "<div class='empty-asset-msg' style='text-align:center; color:#999; font-size:12px; padding:10px;'>자산이 없습니다.</div>";
        if(listCommon.innerHTML === "") listCommon.innerHTML = "<div class='empty-asset-msg' style='text-align:center; color:#999; font-size:12px; padding:10px;'>자산이 없습니다.</div>";

        initAssetDragAndDrop();

        const total = bankTotal + investTotal + creditTotal;
        assetSummary.innerHTML = `
            <div style="font-size: 1.1em; color: #555; margin-bottom: 5px;">현재 총 자산</div>
            <div style="font-size: 2.2em; font-weight: bold; color: #1b5e20; margin-bottom: 20px;">${total.toLocaleString()}원</div>
            <div style="display: flex; justify-content: space-around; margin-bottom: 20px; font-size: 13px;"><span style="color: #1565c0;">👨 남편: <strong>${husbandTotal.toLocaleString()}</strong>원</span><span style="color: #c2185b;">👩 아내: <strong>${wifeTotal.toLocaleString()}</strong>원</span></div>
            <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px;">
                <div style="background: white; padding: 12px 8px; border-radius: 8px; border: 1px solid #c8e6c9;">
                    <div style="font-size: 0.85em; color: #666; margin-bottom: 5px;">🏦 은행 잔고</div><div style="font-size: 1.05em; font-weight: bold; color: ${bankTotal < 0 ? '#d32f2f' : '#2e7d32'}; word-break: break-all;">${bankTotal.toLocaleString()}원</div>
                </div>
                <div style="background: white; padding: 12px 8px; border-radius: 8px; border: 1px solid #c8e6c9;">
                    <div style="font-size: 0.85em; color: #666; margin-bottom: 5px;">📈 투자 금액</div><div style="font-size: 1.05em; font-weight: bold; color: ${investTotal < 0 ? '#d32f2f' : '#2e7d32'}; word-break: break-all;">${investTotal.toLocaleString()}원</div>
                </div>
                <div style="background: white; padding: 12px 8px; border-radius: 8px; border: 1px solid #ffcdd2;">
                    <div style="font-size: 0.85em; color: #666; margin-bottom: 5px;">💳 신용카드</div><div style="font-size: 1.05em; font-weight: bold; color: ${creditTotal < 0 ? '#d32f2f' : '#2e7d32'}; word-break: break-all;">${creditTotal.toLocaleString()}원</div>
                </div>
            </div>
        `;
    }

