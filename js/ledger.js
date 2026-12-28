    // ==========================================
    // [지출 예약 및 주기별 자동 반복 실행]
    // ==========================================
    function getRepeatLabel(repeatType) {
        if (repeatType === 'monthly') return '매월 반복';
        if (repeatType === 'weekly') return '매주 반복';
        if (repeatType === 'yearly') return '매년 반복';
        return '1회 예약';
    }

    function getNextScheduleDate(dateStr, repeatType, anchorDay) {
        const [y, m, d] = dateStr.split('-').map(Number);
        const baseDay = anchorDay || d;
        if (repeatType === 'weekly') {
            return formatLocalDate(new Date(y, m - 1, d + 7));
        }
        if (repeatType === 'monthly') {
            const targetYear = y + Math.floor(m / 12);
            const targetMonth = m % 12;
            const lastDay = new Date(targetYear, targetMonth + 1, 0).getDate();
            return formatLocalDate(new Date(targetYear, targetMonth, Math.min(baseDay, lastDay)));
        }
        if (repeatType === 'yearly') {
            const targetYear = y + 1;
            const lastDay = new Date(targetYear, m, 0).getDate();
            return formatLocalDate(new Date(targetYear, m - 1, Math.min(baseDay, lastDay)));
        }
        return null;
    }

    async function saveScheduledExpense() {
        const date = document.getElementById('date').value;
        const merchant = document.getElementById('merchant').value.trim();
        const amount = Number(document.getElementById('amount').value);
        const category = document.getElementById('category').value.trim() || '예약지출';
        const linkedAssetId = document.getElementById('linked-asset').value;
        const repeat = document.getElementById('schedule-repeat').value;

        if (!date || !merchant || !amount || amount <= 0) {
            alert("예약할 날짜, 결제처, 금액을 모두 입력해주세요!");
            return;
        }

        const todayStr = formatLocalDate(new Date());
        const anchorDay = Number(date.split('-')[2]);
        let nextDate = date;
        let runTodayImmediately = false;

        if (date <= todayStr) {
            if (repeat === 'none') {
                alert(`예약 기능은 오늘(${todayStr})보다 이후 날짜를 선택하거나, 반복 주기를 선택했을 때 사용할 수 있습니다.`);
                return;
            }
            const nextCycle = getNextScheduleDate(date, repeat, anchorDay);
            if (!confirm(`선택하신 날짜(${date})는 오늘 또는 이미 지난 날짜입니다.\n\n지금 즉시 1회 지출을 등록하고, 다음 주기(${nextCycle})부터 [${getRepeatLabel(repeat)}]으로 예약할까요?`)) {
                return;
            }
            runTodayImmediately = true;
            nextDate = nextCycle;
        }

        try {
            if (runTodayImmediately) {
                if (linkedAssetId) {
                    const targetAsset = allAssets.find(a => a.id === linkedAssetId);
                    if (targetAsset) {
                        await getCol("가계부자산목록").doc(linkedAssetId).update({ amount: targetAsset.amount - amount });
                    }
                }
                await getCol("가계부결제내역").add({
                    date: date,
                    merchant: merchant,
                    amount: amount,
                    category: category,
                    type: 'expense',
                    linkedAssetId: linkedAssetId || '',
                    memo: `⏰ 자동예약 (${getRepeatLabel(repeat)})`,
                    timestamp: firebase.firestore.FieldValue.serverTimestamp()
                });
            }

            await getCol("가계부지출예약").add({
                nextDate: nextDate,
                anchorDay: anchorDay,
                merchant: merchant,
                amount: amount,
                category: category,
                linkedAssetId: linkedAssetId || '',
                repeat: repeat,
                timestamp: Date.now()
            });

            alert(`⏰ [${merchant}] ${amount.toLocaleString()}원 지출이 ${nextDate}로 예약되었습니다! (${getRepeatLabel(repeat)})\n해당 날짜가 되면 자동으로 지출 입력 및 자산 차감이 실행됩니다.`);
            cancelEdit();
            document.getElementById('schedule-repeat').value = 'none';
        } catch (error) {
            alert("지출 예약 저장 실패: " + error.message);
        }
    }

    function renderScheduledExpenses() {
        const box = document.getElementById('scheduled-expenses-box');
        const listEl = document.getElementById('scheduled-expenses-list');
        const badgeEl = document.getElementById('scheduled-count-badge');
        if (!box || !listEl) return;

        if (scheduledExpenses.length === 0) {
            box.style.display = 'none';
            listEl.innerHTML = '';
            return;
        }

        box.style.display = 'block';
        if (badgeEl) badgeEl.innerText = `${scheduledExpenses.length}건`;
        listEl.innerHTML = '';

        scheduledExpenses.forEach(item => {
            const targetAsset = item.linkedAssetId ? allAssets.find(a => a.id === item.linkedAssetId) : null;
            const assetText = targetAsset ? ` · 🔗 ${getOwnerBadgeHTML(targetAsset.owner)}${targetAsset.name}` : '';
            const repeatText = getRepeatLabel(item.repeat);

            const row = document.createElement('div');
            row.style = "background: #ffffff; border: 1px solid #ffe0b2; border-radius: 10px; padding: 10px 12px; display: flex; justify-content: space-between; align-items: center; gap: 8px;";
            row.innerHTML = `
                <div style="flex: 1; min-width: 0;">
                    <div style="font-size: 11.5px; color: #e65100; font-weight: 700; margin-bottom: 3px;">
                        📅 예정일: ${item.nextDate} <span style="background: #fff3e0; border: 1px solid #ffcc80; padding: 1px 6px; border-radius: 4px; margin-left: 4px;">${repeatText}</span>
                    </div>
                    <div style="font-size: 14px; color: #191f28; margin-bottom: 2px;">
                        <strong>${item.merchant}</strong> · <strong style="color: #d32f2f;">-${Number(item.amount).toLocaleString()}원</strong>
                    </div>
                    <div style="font-size: 12px; color: #6b7684; display: flex; align-items: center; flex-wrap: wrap;">
                        [${item.category || '예약지출'}]${assetText}
                    </div>
                </div>
                <button type="button" onclick="deleteScheduledExpense('${item.id}')" style="width: auto; margin: 0; padding: 6px 10px; background-color: #8b95a1; font-size: 11.5px; border-radius: 6px; white-space: nowrap;">예약취소</button>
            `;
            listEl.appendChild(row);
        });
    }

    async function deleteScheduledExpense(id) {
        if (confirm("이 지출 예약을 취소하시겠습니까?")) {
            await getCol("가계부지출예약").doc(id).delete();
        }
    }

    let isProcessingSchedules = false;
    const processedScheduleKeys = new Set();

    async function processDueScheduledExpenses() {
        if (!isAssetsLoaded || !isScheduledLoaded || isProcessingSchedules) return;
        if (scheduledExpenses.length === 0) return;

        const todayStr = formatLocalDate(new Date());
        const dueItems = scheduledExpenses.filter(item => item.nextDate && item.nextDate <= todayStr);
        if (dueItems.length === 0) return;

        isProcessingSchedules = true;
        let executedCount = 0;

        try {
            for (const item of dueItems) {
                let currentDueDate = item.nextDate;
                const amtNum = Number(item.amount) || 0;
                let safetyLoop = 0;

                while (currentDueDate && currentDueDate <= todayStr && safetyLoop < 24) {
                    safetyLoop++;
                    const execKey = `${item.id}_${currentDueDate}`;
                    if (processedScheduleKeys.has(execKey)) break;
                    processedScheduleKeys.add(execKey);

                    await getCol("가계부결제내역").add({
                        date: currentDueDate,
                        merchant: item.merchant,
                        amount: amtNum,
                        category: item.category || '예약지출',
                        type: 'expense',
                        linkedAssetId: item.linkedAssetId || '',
                        memo: item.repeat && item.repeat !== 'none' ? `⏰ 자동예약 (${getRepeatLabel(item.repeat)})` : '⏰ 예약지출',
                        timestamp: firebase.firestore.FieldValue.serverTimestamp()
                    });

                    if (item.linkedAssetId) {
                        const targetAsset = allAssets.find(a => a.id === item.linkedAssetId);
                        if (targetAsset) {
                            targetAsset.amount -= amtNum;
                            await getCol("가계부자산목록").doc(targetAsset.id).update({ amount: targetAsset.amount });
                        }
                    }

                    executedCount++;

                    if (!item.repeat || item.repeat === 'none') {
                        currentDueDate = null;
                        break;
                    } else {
                        currentDueDate = getNextScheduleDate(currentDueDate, item.repeat, item.anchorDay);
                    }
                }

                if (!currentDueDate) {
                    await getCol("가계부지출예약").doc(item.id).delete();
                } else if (currentDueDate !== item.nextDate) {
                    await getCol("가계부지출예약").doc(item.id).update({ nextDate: currentDueDate });
                }
            }

            if (executedCount > 0) {
                alert(`⏰ 예약된 지출 ${executedCount}건이 날짜가 되어 자동으로 등록되었습니다!`);
            }
        } catch (error) {
            console.error("예약 지출 자동 처리 오류:", error);
        } finally {
            isProcessingSchedules = false;
        }
    }

   // ==========================================
    // [고정 지출 원클릭 저장 / 실행 / 삭제 (별칭 지원)]
    // ==========================================
    async function saveFixedExpense() {
        const merchant = document.getElementById('merchant').value.trim();
        const amount = Number(document.getElementById('amount').value);
        const category = document.getElementById('category').value.trim();
        const linkedAssetId = document.getElementById('linked-asset').value;

        if (!merchant || !amount || amount <= 0) {
            alert("고정 지출로 저장할 결제처와 금액을 먼저 입력해주세요!");
            return;
        }

        const aliasInput = prompt("고정 지출 버튼에 표시할 별칭을 입력하세요:\n(예: 아파트 관리비, 넷플릭스, 휴대폰요금)", merchant);
        if (aliasInput === null) return;
        const alias = aliasInput.trim() || merchant;

        try {
            await getCol("가계부고정지출").add({
                alias: alias,
                merchant: merchant,
                amount: amount,
                category: category || '고정지출',
                linkedAssetId: linkedAssetId || '',
                timestamp: Date.now()
            });
            alert(`📌 [${alias}] (${amount.toLocaleString()}원) 항목이 고정 지출 버튼으로 저장되었습니다!`);
        } catch (error) {
            alert("고정 지출 저장 실패: " + error.message);
        }
    }

    function openFixedExpenseModal() {
        const modal = document.getElementById('fixed-expense-modal');
        const dateSpan = document.getElementById('fixed-modal-selected-date');
        if (dateSpan) {
            dateSpan.innerText = document.getElementById('date').value || formatLocalDate(new Date());
        }
        renderFixedExpenses();
        if (modal) {
            modal.style.display = 'flex';
            history.pushState({ section: currentSection, fixedModal: true }, '');
        }
    }

    function closeFixedExpenseModal() {
        const modal = document.getElementById('fixed-expense-modal');
        if (modal) modal.style.display = 'none';
        if (history.state && history.state.fixedModal) {
            history.replaceState({ section: currentSection }, '');
        }
    }

    function renderFixedExpenses() {
        const badge = document.getElementById('fixed-expense-count-badge');
        if (badge) badge.innerText = `${fixedExpenses.length}건 ▾`;

        const container = document.getElementById('fixed-expenses-container');
        if (!container) return;
        container.innerHTML = '';

        if (fixedExpenses.length === 0) {
            container.innerHTML = '<div style="text-align: center; font-size: 13px; color: #7cb342; padding: 20px 8px;">저장된 고정 지출이 없습니다.<br>입력 화면에서 내용 입력 후 [⭐ 현재 입력내용 고정지출로 저장]을 눌러보세요.</div>';
            return;
        }

        fixedExpenses.forEach(item => {
            const targetAsset = item.linkedAssetId ? allAssets.find(a => a.id === item.linkedAssetId) : null;
            const ownerBadge = targetAsset ? getOwnerBadgeHTML(targetAsset.owner) : '';
            const displayAlias = item.alias || item.merchant;
            const tooltip = `결제처: ${item.merchant} / 항목: ${item.category || '고정지출'}${targetAsset ? ' / 연결자산: ' + targetAsset.name : ''}`;

            const chip = document.createElement('div');
            chip.className = 'sortable-chip';
            chip.dataset.id = item.id;
            chip.title = tooltip;
            chip.style = "background: #ffffff; color: #1b5e20; padding: 6px 11px; border-radius: 20px; font-size: 12px; cursor: pointer; display: flex; align-items: center; gap: 6px; border: 1px solid #81c784; box-shadow: 0 1px 2px rgba(0,0,0,0.05);";
            chip.innerHTML = `
                <span class="drag-handle" onclick="event.stopPropagation()" style="font-size: 13px; padding-right: 2px;">⋮⋮</span>
                <span onclick="applyFixedExpense('${item.id}')" style="font-weight: bold; display: flex; align-items: center; gap: 3px;">
                    📌 ${ownerBadge}${displayAlias} · ${Number(item.amount).toLocaleString()}원
                </span>
                <span onclick="deleteFixedExpense('${item.id}')" style="color: #d32f2f; font-weight: bold; padding-left: 5px; border-left: 1px solid #c8e6c9;">✕</span>
            `;
            container.appendChild(chip);
        });
        initChipSortable('fixed-expenses-container', '가계부고정지출', fixedExpenses);
    }

    async function applyFixedExpense(id) {
        const item = fixedExpenses.find(f => f.id === id);
        if (!item) return;

        const targetDate = document.getElementById('date').value || formatLocalDate(new Date());
        const amountNum = Number(item.amount);
        const targetAsset = item.linkedAssetId ? allAssets.find(a => a.id === item.linkedAssetId) : null;
        const assetInfo = targetAsset ? `\n연결 자산: ${targetAsset.name} (잔액 차감)` : '';
        const displayAlias = item.alias || item.merchant;
        const titleLine = (item.alias && item.alias !== item.merchant)
            ? `📌 [${displayAlias}] (결제처: ${item.merchant})`
            : `📌 [${item.merchant}]`;

        if (!confirm(`${titleLine} ${amountNum.toLocaleString()}원 (${item.category})${assetInfo}\n\n선택된 날짜(${targetDate})의 지출로 바로 등록할까요?`)) {
            return;
        }

        try {
            if (targetAsset) {
                await getCol("가계부자산목록").doc(targetAsset.id).update({ amount: targetAsset.amount - amountNum });
            }
            await getCol("가계부결제내역").add({
                date: targetDate,
                merchant: item.merchant,
                amount: amountNum,
                category: item.category || '고정지출',
                type: 'expense',
                linkedAssetId: targetAsset ? targetAsset.id : '',
                timestamp: firebase.firestore.FieldValue.serverTimestamp()
            });
            alert(`✅ '${displayAlias}' 지출이 등록되었습니다!`);
        } catch (error) {
            alert("고정 지출 등록 실패: " + error.message);
        }
    }

    async function deleteFixedExpense(id) {
        if (confirm("이 고정 지출 버튼을 삭제하시겠습니까?")) {
            await getCol("가계부고정지출").doc(id).delete();
        }
    }

    // ==========================================
    // [가계부] 관련 코드
    // ==========================================
    function editDataById(id) {
        const item = allPayments.find(p => p.id === id);
        if (!item) return;
        if (currentSection !== 'ledger') showSection('ledger');
        editData(item.id, item.date, item.merchant, Number(item.amount) || 0, item.category || '', item.linkedAssetId || '');
    }

    function editData(id, date, merchant, amount, category, linkedAssetId) {
        editingId = id;
        document.getElementById('date').value = date; document.getElementById('merchant').value = merchant;
        document.getElementById('amount').value = amount; document.getElementById('category').value = category;
        setCustomAssetSelect('linked-asset', linkedAssetId || '');
        document.getElementById('input-buttons').style.display = "none";
        document.getElementById('save-fixed-btn').style.display = "none";
        document.getElementById('schedule-action-row').style.display = "none";
        document.getElementById('edit-buttons').style.display = "flex";
        
        const inputBox = document.getElementById('ledger-input-box');
        if (inputBox) inputBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function cancelEdit() {
        editingId = null;
        document.getElementById('input-buttons').style.display = "flex";
        document.getElementById('save-fixed-btn').style.display = "block";
        document.getElementById('schedule-action-row').style.display = "flex";
        document.getElementById('edit-buttons').style.display = "none";
        document.getElementById('merchant').value = ''; document.getElementById('amount').value = '';
        document.getElementById('category').value = '';
        setCustomAssetSelect('linked-asset', lastSelectedLinkedAssetId);
        document.getElementById('date').value = formatLocalDate(new Date());
        const msgBox = document.getElementById('smart-match-msg');
        if (msgBox) msgBox.style.display = 'none';
    }

    async function saveData(type) {
        const date = document.getElementById('date').value; const merchant = document.getElementById('merchant').value;
        const amount = document.getElementById('amount').value; const category = document.getElementById('category').value;
        const linkedAssetId = document.getElementById('linked-asset').value; const amountNum = Number(amount);

        if(!merchant || !amount) { alert("결제처와 금액을 적어주세요!"); return; }

        try {
            if (editingId) {
                const oldDoc = await getCol("가계부결제내역").doc(editingId).get();
                const oldData = oldDoc.data();
                if (oldData.linkedAssetId) {
                    const oldAsset = allAssets.find(a => a.id === oldData.linkedAssetId);
                    if (oldAsset) {
                        let restoredAmt = oldAsset.amount;
                        if (oldData.type === 'income') restoredAmt -= Number(oldData.amount); else if (oldData.type === 'expense') restoredAmt += Number(oldData.amount);
                        oldAsset.amount = restoredAmt; 
                        await getCol("가계부자산목록").doc(oldData.linkedAssetId).update({ amount: restoredAmt });
                    }
                }
                if (linkedAssetId) {
                    const newAsset = allAssets.find(a => a.id === linkedAssetId);
                    if (newAsset) {
                        let newAmt = newAsset.amount;
                        if (type === 'income') newAmt += amountNum; else if (type === 'expense') newAmt -= amountNum;
                        await getCol("가계부자산목록").doc(linkedAssetId).update({ amount: newAmt });
                    }
                }
                await getCol("가계부결제내역").doc(editingId).update({
                    date: date, merchant: merchant, amount: amountNum, category: category, type: type, linkedAssetId: linkedAssetId
                });
                alert("내역이 수정되고 자산 잔고가 업데이트되었습니다!");
                cancelEdit();
            } else {
                if (linkedAssetId) {
                    const targetAsset = allAssets.find(a => a.id === linkedAssetId);
                    if (targetAsset) {
                        let newAmount = targetAsset.amount;
                        if (type === 'income') newAmount += amountNum; else if (type === 'expense') newAmount -= amountNum; 
                        await getCol("가계부자산목록").doc(linkedAssetId).update({ amount: newAmount });
                    }
                }
                await getCol("가계부결제내역").add({
                    date: date, merchant: merchant, amount: amountNum, category: category, type: type, linkedAssetId: linkedAssetId, timestamp: firebase.firestore.FieldValue.serverTimestamp()
                });
                alert(linkedAssetId ? "자산 잔액이 변경되고 내역이 저장되었습니다!" : "내역이 저장되었습니다!");
                cancelEdit();
            }
        } catch (error) { alert("처리 실패! " + error.message); }
    }

    async function deletePaymentItem(id) {
        if (!confirm("이 내역을 삭제하시겠습니까? (연결된 자산 잔고도 원래대로 복구됩니다)")) return;
        try {
            const targetItem = allPayments.find(p => p.id === id);
            if (!targetItem) { await getCol("가계부결제내역").doc(id).delete(); return; }
            const amt = Number(targetItem.amount) || 0;
            if (targetItem.type === 'transfer' && targetItem.fromAssetId && targetItem.toAssetId) {
                const fromAsset = allAssets.find(a => a.id === targetItem.fromAssetId); const toAsset = allAssets.find(a => a.id === targetItem.toAssetId);
                if (fromAsset) await getCol("가계부자산목록").doc(fromAsset.id).update({ amount: fromAsset.amount + amt });
                if (toAsset) await getCol("가계부자산목록").doc(toAsset.id).update({ amount: toAsset.amount - amt });
            } 
            else if (targetItem.linkedAssetId) {
                const targetAsset = allAssets.find(a => a.id === targetItem.linkedAssetId);
                if (targetAsset) {
                    let restoredAmount = targetAsset.amount;
                    if (targetItem.type === 'income') restoredAmount -= amt; else if (targetItem.type === 'expense') restoredAmount += amt; 
                    await getCol("가계부자산목록").doc(targetItem.linkedAssetId).update({ amount: restoredAmount });
                }
            }
            await getCol("가계부결제내역").doc(id).delete();
            alert("내역이 삭제되고 자산 잔고가 원복되었습니다.");
        } catch (error) { alert("삭제 중 오류 발생: " + error.message); }
    }

    // ==========================================
    // [최근 입력어 5개 추천 & 스마트 자동 매칭 기능]
    // ==========================================
    function getSortedNonTransferPayments() {
        return [...allPayments]
            .filter(p => p.type !== 'transfer')
            .sort((a, b) => {
                if (a.date !== b.date) return b.date.localeCompare(a.date);
                const tA = a.timestamp && a.timestamp.seconds ? a.timestamp.seconds : 0;
                const tB = b.timestamp && b.timestamp.seconds ? b.timestamp.seconds : 0;
                return tB - tA;
            });
    }

  // limit을 주면 상위 N개(최근 5개), 안 주면 지금까지 사용한 전체 고유 목록 반환
    function getAllUniqueValues(field, limit) {
        const sorted = getSortedNonTransferPayments().filter(p => p[field] && String(p[field]).trim() !== '');
        const unique = [];
        for (const item of sorted) {
            const val = String(item[field]).trim();
            if (!unique.includes(val)) {
                unique.push(val);
                if (limit && unique.length >= limit) break;
            }
        }
        return unique;
    }

    function autoFillFromMerchant(merchantName, forceOverwrite) {
        if (!merchantName || editingId) return;
        const target = merchantName.trim().toLowerCase();
        if (!target) return;

        const sorted = getSortedNonTransferPayments();
        const match = sorted.find(p => p.merchant && String(p.merchant).trim().toLowerCase() === target);
        if (!match) return;

        const catInput = document.getElementById('category');
        let changed = false;

        if (match.category && (forceOverwrite || !catInput.value.trim())) {
            catInput.value = match.category;
            changed = true;
        }

        if (changed) {
            const msgBox = document.getElementById('smart-match-msg');
            if (msgBox) {
                msgBox.innerText = "✨ 이전 내역을 바탕으로 항목을 자동 입력했습니다.";
                msgBox.style.display = 'block';
                setTimeout(() => { msgBox.style.display = 'none'; }, 3000);
            }
        }
    }

    function createAutocompleteRow(val, badgeLabel, badgeColor, input, box, field) {
        const itemDiv = document.createElement('div');
        itemDiv.className = 'recent-item';
        itemDiv.innerHTML = `
            <span style="display: flex; align-items: center; gap: 6px;">
                <span>${val}</span>
                <span style="font-size: 10px; padding: 1px 5px; border-radius: 3px; background: ${badgeColor.bg}; color: ${badgeColor.text}; font-weight: bold;">${badgeLabel}</span>
            </span>
            <span style="font-size: 11px; color: #81c784;">선택 ↵</span>
        `;
        itemDiv.addEventListener('click', () => {
            input.value = val;
            box.style.display = 'none';
            if (field === 'merchant') {
                autoFillFromMerchant(val, true);
            }
        });
        return itemDiv;
    }

    function showRecentDropdown(field) {
        const otherField = field === 'merchant' ? 'category' : 'merchant';
        const otherBox = document.getElementById(otherField + '-recent-box');
        if (otherBox) otherBox.style.display = 'none';

        const input = document.getElementById(field);
        const box = document.getElementById(field + '-recent-box');
        if (!input || !box) return;

        const keyword = input.value.trim().toLowerCase();
        const recent5 = getAllUniqueValues(field, 5);

        // 1. 입력칸이 비어있을 때: 최근 입력어 5가지만 표시
        if (keyword === '') {
            if (recent5.length === 0) {
                box.style.display = 'none';
                return;
            }
            box.innerHTML = `<div class="recent-dropdown-header">🕒 최근 입력어 (클릭 시 자동입력)</div>`;
            recent5.forEach(val => {
                box.appendChild(createAutocompleteRow(val, '최근', { bg: '#e8f5e9', text: '#2e7d32' }, input, box, field));
            });
            box.style.display = 'block';
            return;
        }

        // 2. 글자를 입력 중일 때: 최근 5개 중 일치 항목 + 전체 과거 내역 중 일치 항목 모두 검색
        const allHistory = getAllUniqueValues(field);
        const recentMatches = recent5.filter(val => val.toLowerCase().includes(keyword) && val.toLowerCase() !== keyword);
        const pastMatches = allHistory.filter(val => !recent5.includes(val) && val.toLowerCase().includes(keyword) && val.toLowerCase() !== keyword).slice(0, 10);

        if (recentMatches.length === 0 && pastMatches.length === 0) {
            box.style.display = 'none';
            return;
        }

        box.innerHTML = `<div class="recent-dropdown-header">🔍 자동완성 추천 (클릭 시 선택)</div>`;

        recentMatches.forEach(val => {
            box.appendChild(createAutocompleteRow(val, '최근', { bg: '#e8f5e9', text: '#2e7d32' }, input, box, field));
        });

        if (pastMatches.length > 0) {
            if (recentMatches.length > 0) {
                const subHeader = document.createElement('div');
                subHeader.className = 'recent-dropdown-sub';
                subHeader.innerText = '📜 이전 사용 내역에서 찾은 항목';
                box.appendChild(subHeader);
            }
            pastMatches.forEach(val => {
                box.appendChild(createAutocompleteRow(val, '이전내역', { bg: '#e3f2fd', text: '#1565c0' }, input, box, field));
            });
        }

        box.style.display = 'block';
    }

    ['merchant', 'category'].forEach(field => {
        const el = document.getElementById(field);
        if (el) {
            el.setAttribute('autocomplete', 'off');
            el.addEventListener('focus', () => showRecentDropdown(field));
            el.addEventListener('input', () => showRecentDropdown(field));
            if (field === 'merchant') {
                el.addEventListener('blur', () => {
                    setTimeout(() => autoFillFromMerchant(el.value, false), 150);
                });
            }
        }
    });

    document.addEventListener('click', (e) => {
        const merchantGroup = document.getElementById('merchant-group');
        const categoryGroup = document.getElementById('category-group');
        if (merchantGroup && !merchantGroup.contains(e.target)) {
            document.getElementById('merchant-recent-box').style.display = 'none';
        }
        if (categoryGroup && !categoryGroup.contains(e.target)) {
            document.getElementById('category-recent-box').style.display = 'none';
        }
    });

    // ==========================================
    // [결제 목록 가리기 스위치 ON / OFF]
    // ==========================================
    function togglePaymentListVisibility() {
        const toggle = document.getElementById('hide-payment-toggle');
        const bodyEl = document.getElementById('payment-list-body');
        const hiddenMsgEl = document.getElementById('payment-list-hidden-msg');
        const statusEl = document.getElementById('hide-payment-status');
        if (!toggle || !bodyEl) return;

        const isHidden = toggle.checked;
        bodyEl.style.display = isHidden ? 'none' : 'block';
        if (hiddenMsgEl) hiddenMsgEl.style.display = isHidden ? 'block' : 'none';
        if (statusEl) {
            statusEl.innerText = isHidden ? '가리기 ON' : '가리기 OFF';
            statusEl.style.color = isHidden ? '#2e7d32' : '#6b7684';
        }
        localStorage.setItem('hidePaymentList', isHidden ? 'true' : 'false');
    }

    (function initPaymentListVisibility() {
        const toggle = document.getElementById('hide-payment-toggle');
        if (toggle && localStorage.getItem('hidePaymentList') === 'true') {
            toggle.checked = true;
            togglePaymentListVisibility();
        }
    })();
// ==========================================
    // [거래 내역 날짜 지정 복사 기능]
    // ==========================================
    function openCopyTransactionModal(paymentId) {
        const item = allPayments.find(p => p.id === paymentId);
        if (!item) {
            alert("복사할 원본 내역을 찾을 수 없습니다.");
            return;
        }
        if (item.type === 'transfer') {
            alert("자산 이체 내역은 복사 기능을 지원하지 않습니다.");
            return;
        }

        // 이번 달(현재 월) 기준으로 원본 일자(DD)를 맞춘 기본 날짜 계산
        const now = new Date();
        const curYear = now.getFullYear();
        const curMonth = now.getMonth() + 1;
        const origDay = (item.date && item.date.length >= 10) ? (Number(item.date.slice(8, 10)) || now.getDate()) : now.getDate();
        const maxDayInCurMonth = new Date(curYear, curMonth, 0).getDate();
        const targetDay = Math.min(origDay, maxDayInCurMonth);
        const defaultTargetDate = `${curYear}-${String(curMonth).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`;

        const isIncome = item.type === 'income';
        const typeBadge = isIncome
            ? `<span style="background: #e3f2fd; color: #1976d2; padding: 2px 7px; border-radius: 4px; font-size: 11px; font-weight: 700;">수입</span>`
            : `<span style="background: #ffebee; color: #d32f2f; padding: 2px 7px; border-radius: 4px; font-size: 11px; font-weight: 700;">지출</span>`;

        const linkedAsset = item.linkedAssetId ? allAssets.find(a => a.id === item.linkedAssetId) : null;
        const assetLine = linkedAsset
            ? `<div style="font-size: 12px; color: #1565c0; margin-top: 3px;">🔗 연결 자산: <strong>${linkedAsset.name}</strong> (잔액 자동 반영)</div>`
            : `<div style="font-size: 12px; color: #6b7684; margin-top: 3px;">🔗 연결 자산 없음</div>`;

        document.getElementById('copy-tx-source-id').value = item.id;
        document.getElementById('copy-tx-date').value = defaultTargetDate;
        document.getElementById('copy-tx-amount').value = Number(item.amount) || 0;
        document.getElementById('copy-tx-memo').value = item.memo || '';
        document.getElementById('copy-tx-summary').innerHTML = `
            <div style="font-size: 11.5px; color: #6b7684; margin-bottom: 4px;">원본 날짜: ${item.date} · ${typeBadge}</div>
            <div style="font-size: 15px; font-weight: 800;">${item.merchant} <span style="font-size: 12.5px; font-weight: 500; color: #555;">[${item.category || '기타'}]</span></div>
            ${assetLine}
        `;

        document.getElementById('copy-tx-modal').style.display = 'flex';
    }

    function closeCopyTransactionModal() {
        const modal = document.getElementById('copy-tx-modal');
        if (modal) modal.style.display = 'none';
    }

    async function executeCopyTransaction() {
        const sourceId = document.getElementById('copy-tx-source-id').value;
        const targetDate = document.getElementById('copy-tx-date').value;
        const amountNum = Number(document.getElementById('copy-tx-amount').value);
        const memoVal = document.getElementById('copy-tx-memo').value.trim();

        const item = allPayments.find(p => p.id === sourceId);
        if (!item) {
            alert("원본 내역을 찾을 수 없습니다.");
            closeCopyTransactionModal();
            return;
        }
        if (!targetDate) {
            alert("복사할 날짜를 선택해주세요.");
            return;
        }
        if (!amountNum || amountNum <= 0) {
            alert("올바른 금액을 입력해주세요.");
            return;
        }

        const btn = document.getElementById('copy-tx-submit-btn');
        if (btn) {
            btn.disabled = true;
            btn.innerText = '복사 등록 중...';
        }

        try {
            const txType = item.type === 'income' ? 'income' : 'expense';
            await getCol("가계부결제내역").add({
                date: targetDate,
                merchant: item.merchant || '',
                amount: amountNum,
                category: item.category || '기타',
                type: txType,
                linkedAssetId: item.linkedAssetId || '',
                memo: memoVal,
                timestamp: firebase.firestore.FieldValue.serverTimestamp()
            });

            if (item.linkedAssetId && allAssets.some(a => a.id === item.linkedAssetId)) {
                const delta = txType === 'income' ? amountNum : -amountNum;
                await getCol("가계부자산목록").doc(item.linkedAssetId).update({
                    amount: firebase.firestore.FieldValue.increment(delta)
                });
            }

            closeCopyTransactionModal();
            const calModal = document.getElementById('calendar-modal');
            if (calModal && calModal.style.display === 'flex') {
                calModal.style.display = 'none';
            }

            const typeLabel = txType === 'income' ? '수입' : '지출';
            alert(`✅ ${targetDate} 날짜로 [${item.merchant} ${amountNum.toLocaleString()}원] ${typeLabel} 내역이 복사되었습니다!`);
        } catch (error) {
            alert("내역 복사 실패: " + error.message);
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerText = '이 날짜로 복사 등록';
            }
        }
    }

