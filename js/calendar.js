    // ==========================================
    // [월 목표 예산 설정]
    // ==========================================
    async function setMonthlyBudget() {
        const currentStr = monthlyBudget > 0 ? String(monthlyBudget) : '';
        const input = prompt("한 달 목표 지출 예산을 숫자로 입력하세요 (0 입력 시 해제):", currentStr);
        if (input === null) return;
        const val = Number(input.replace(/,/g, '').trim());
        if (isNaN(val) || val < 0) {
            alert("올바른 금액(숫자)을 입력해주세요.");
            return;
        }
        try {
            await getCol("가계부설정").doc("budget").set({ monthlyBudget: val }, { merge: true });
        } catch (error) {
            alert("예산 저장 실패: " + error.message);
        }
    }

    // ==========================================
    // [달력 렌더링 & 날짜 클릭 상세 팝업 로직]
    // ==========================================
    function changeCalendarMonth(offset) {
        currentCalMonth += offset;
        if(currentCalMonth < 0) { currentCalMonth = 11; currentCalYear--; }
        else if(currentCalMonth > 11) { currentCalMonth = 0; currentCalYear++; }
        renderCalendar();
    }

    function renderCalendar() {
        const calBody = document.getElementById("calendar-body");
        if(!calBody) return;
        calBody.innerHTML = "";
        const monthTitle = document.getElementById("calendar-month-title");
        monthTitle.innerText = `${currentCalYear}년 ${currentCalMonth + 1}월`;

        const firstDay = new Date(currentCalYear, currentCalMonth, 1).getDay(); 
        const daysInMonth = new Date(currentCalYear, currentCalMonth + 1, 0).getDate(); 

        const paymentsByDate = {};
        allPayments.forEach(p => {
            if(!paymentsByDate[p.date]) paymentsByDate[p.date] = [];
            paymentsByDate[p.date].push(p);
        });

        for(let i=0; i<firstDay; i++) {
            const cell = document.createElement('div');
            cell.className = 'calendar-cell empty';
            calBody.appendChild(cell);
        }

        for(let d=1; d<=daysInMonth; d++) {
            const cell = document.createElement('div');
            cell.className = 'calendar-cell';
            
            let dayColor = '';
            const dayOfWeek = new Date(currentCalYear, currentCalMonth, d).getDay();
            if(dayOfWeek === 0) dayColor = 'sunday';
            if(dayOfWeek === 6) dayColor = 'saturday';

            const mm = String(currentCalMonth + 1).padStart(2, '0');
            const dd = String(d).padStart(2, '0');
            const dateStr = `${currentCalYear}-${mm}-${dd}`;
            
            cell.onclick = () => openCalendarModal(dateStr);

            let cellHtml = `<div class="calendar-date ${dayColor}">${d}</div>`;
            
            if(paymentsByDate[dateStr]) {
                let dayIncome = 0;
                let dayExpense = 0;

                paymentsByDate[dateStr].forEach(item => {
                    const amt = Number(item.amount) || 0;
                    if(item.type === 'income') dayIncome += amt;
                    else if(item.type === 'expense') dayExpense += amt;
                });

                if(dayIncome > 0) {
                    cellHtml += `<div class="calendar-item cal-income" style="font-weight:bold;">+${dayIncome.toLocaleString()}원</div>`;
                }
                if(dayExpense > 0) {
                    cellHtml += `<div class="calendar-item cal-expense" style="font-weight:bold;">-${dayExpense.toLocaleString()}원</div>`;
                }
            }
            cell.innerHTML = cellHtml;
            calBody.appendChild(cell);
        }
        renderCalendarAssetSummary();
    }

    function renderCalendarAssetSummary() {
        const summaryContainer = document.getElementById("calendar-asset-summary");
        if (!summaryContainer) return;

        const mm = String(currentCalMonth + 1).padStart(2, '0');
        const ymPrefix = `${currentCalYear}-${mm}`;
        const monthLabel = `${currentCalMonth + 1}월`;

        const assetStats = {};
        let unlinkedIncome = 0;
        let unlinkedExpense = 0;
        let unlinkedCount = 0;

        allPayments.forEach(p => {
            if (!p.date || !p.date.startsWith(ymPrefix)) return;
            if (p.type === 'transfer') return;

            const amt = Number(p.amount) || 0;
            const asset = p.linkedAssetId ? allAssets.find(a => a.id === p.linkedAssetId) : null;

            if (asset) {
                if (!assetStats[asset.id]) {
                    assetStats[asset.id] = { asset: asset, income: 0, expense: 0, count: 0 };
                }
                if (p.type === 'income') assetStats[asset.id].income += amt;
                else assetStats[asset.id].expense += amt;
                assetStats[asset.id].count += 1;
            } else {
                if (p.type === 'income') unlinkedIncome += amt;
                else unlinkedExpense += amt;
                unlinkedCount += 1;
            }
        });

        const usedList = allAssets
            .filter(a => assetStats[a.id])
            .map(a => assetStats[a.id]);

        let listHtml = '';
        usedList.forEach(({ asset, income, expense, count }) => {
            let typeIcon = '🏦';
            if (asset.type === 'invest') typeIcon = '📈';
            else if (asset.type === 'credit') typeIcon = '💳';

            const incomeHtml = income > 0 ? `<span style="color: #1976d2; font-weight: 700;">+${income.toLocaleString()}원</span>` : '';
            const expenseHtml = expense > 0 ? `<span style="color: #d32f2f; font-weight: 700;">-${expense.toLocaleString()}원</span>` : '';
            const divider = (income > 0 && expense > 0) ? `<span style="color: #ccc; margin: 0 5px;">|</span>` : '';

            listHtml += `
                <div onclick="openAssetModalFromCalendar('${asset.id}')" style="background: #ffffff; border: 1px solid #e5e8eb; border-radius: 10px; padding: 11px 13px; margin-bottom: 8px; display: flex; justify-content: space-between; align-items: center; gap: 8px; cursor: pointer;">
                    <div style="display: flex; align-items: center; gap: 4px; flex-wrap: wrap;">
                        ${getOwnerBadgeHTML(asset.owner)}
                        <span style="font-size: 13px;">${typeIcon}</span>
                        <strong style="font-size: 14px; color: #191f28;">${asset.name}</strong>
                        <span style="font-size: 11px; color: #8b95a1; margin-left: 2px;">(${count}건)</span>
                    </div>
                    <div style="display: flex; align-items: center; gap: 6px; font-size: 13.5px; text-align: right; white-space: nowrap;">
                        <span>${incomeHtml}${divider}${expenseHtml}</span>
                        <span style="color: #8b95a1; font-size: 12px;">▾</span>
                    </div>
                </div>
            `;
        });

        if (unlinkedCount > 0) {
            const incomeHtml = unlinkedIncome > 0 ? `<span style="color: #1976d2; font-weight: 700;">+${unlinkedIncome.toLocaleString()}원</span>` : '';
            const expenseHtml = unlinkedExpense > 0 ? `<span style="color: #d32f2f; font-weight: 700;">-${unlinkedExpense.toLocaleString()}원</span>` : '';
            const divider = (unlinkedIncome > 0 && unlinkedExpense > 0) ? `<span style="color: #ccc; margin: 0 5px;">|</span>` : '';

            listHtml += `
                <div onclick="openAssetModalFromCalendar('unlinked')" style="background: #fafafa; border: 1px dashed #d9dfe6; border-radius: 10px; padding: 11px 13px; margin-bottom: 8px; display: flex; justify-content: space-between; align-items: center; gap: 8px; cursor: pointer;">
                    <div style="display: flex; align-items: center; gap: 5px;">
                        <span style="background: #f2f4f6; color: #6b7684; padding: 2px 6px; border-radius: 5px; font-size: 11px; font-weight: 700;">미지정</span>
                        <span style="font-size: 13.5px; color: #4e5968; font-weight: 600;">연결 자산 없음</span>
                        <span style="font-size: 11px; color: #8b95a1;">(${unlinkedCount}건)</span>
                    </div>
                    <div style="display: flex; align-items: center; gap: 6px; font-size: 13.5px; text-align: right; white-space: nowrap;">
                        <span>${incomeHtml}${divider}${expenseHtml}</span>
                        <span style="color: #8b95a1; font-size: 12px;">▾</span>
                    </div>
                </div>
            `;
        }

        if (listHtml === '') {
            listHtml = `<div style="text-align: center; color: #8b95a1; font-size: 13px; padding: 16px 8px;">${monthLabel}에 기록된 수입·지출 내역이 없습니다.</div>`;
        }

        summaryContainer.innerHTML = `
            <div style="background: #f8faf9; border: 1px solid #d8e8dc; border-radius: 14px; padding: 14px;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; padding-bottom: 8px; border-bottom: 1px dashed #c8e6c9;">
                    <h3 style="margin: 0; font-size: 15px; font-weight: 800; color: #1b5e20;">💳 ${monthLabel} 계좌·신용카드별 수입/지출</h3>
                    <span style="font-size: 11px; color: #6b7684;">클릭 시 내역 팝업</span>
                </div>
                ${listHtml}
            </div>
        `;
    }

    function openAssetModalFromCalendar(assetId) {
        const modal = document.getElementById('calendar-modal');
        const title = document.getElementById('modal-date-title');
        const summary = document.getElementById('modal-day-summary');
        const list = document.getElementById('modal-day-list');
        const addBtn = document.getElementById('modal-add-btn');

        const mm = String(currentCalMonth + 1).padStart(2, '0');
        const ymPrefix = `${currentCalYear}-${mm}`;
        const monthLabel = `${currentCalMonth + 1}월`;

        let matchedItems = [];
        if (assetId === 'unlinked') {
            title.innerText = `📋 ${monthLabel} 연결 자산 없음 내역`;
            matchedItems = allPayments.filter(p =>
                p.date && p.date.startsWith(ymPrefix) && p.type !== 'transfer' &&
                (!p.linkedAssetId || !allAssets.some(a => a.id === p.linkedAssetId))
            );
        } else {
            const asset = allAssets.find(a => a.id === assetId);
            const ownerPrefix = asset ? (asset.owner === 'husband' ? '[남편] ' : (asset.owner === 'wife' ? '[아내] ' : '[공동] ')) : '';
            title.innerText = `💳 ${monthLabel} ${ownerPrefix}${asset ? asset.name : ''} 내역`;
            matchedItems = allPayments.filter(p =>
                p.date && p.date.startsWith(ymPrefix) && p.type !== 'transfer' && p.linkedAssetId === assetId
            );
        }

        matchedItems.sort((a, b) => {
            const dateDiff = (b.date || '').localeCompare(a.date || '');
            if (dateDiff !== 0) return dateDiff;
            return getPaymentTimeMs(b) - getPaymentTimeMs(a);
        });

        const balanceMap = assetId !== 'unlinked' ? buildAssetBalanceMap(assetId) : {};
        let totalIncome = 0;
        let totalExpense = 0;
        list.innerHTML = '';

        if (matchedItems.length === 0) {
            list.innerHTML = '<div style="text-align: center; color: #888; padding: 30px 10px; font-size: 14px;">표시할 내역이 없습니다.</div>';
        } else {
            matchedItems.forEach(item => {
                const amt = Number(item.amount) || 0;
                let amountHtml = '';
                let badgeHtml = '';

                if (item.type === 'income') {
                    totalIncome += amt;
                    amountHtml = `<strong style="color: #1976d2;">+${amt.toLocaleString()}원</strong>`;
                    badgeHtml = `<span style="background: #e3f2fd; color: #1976d2; padding: 2px 6px; border-radius: 4px; font-size: 11px;">수입</span>`;
                } else {
                    totalExpense += amt;
                    amountHtml = `<strong style="color: #191f28;">-${amt.toLocaleString()}원</strong>`;
                    badgeHtml = `<span style="background: #ffebee; color: #d32f2f; padding: 2px 6px; border-radius: 4px; font-size: 11px;">지출</span>`;
                }

                const postBal = balanceMap[item.id];
                const balanceHtml = postBal !== undefined
                    ? `<div style="font-size: 11.5px; color: #6b7684; margin-top: 2px;">잔액 ${Number(postBal).toLocaleString()}원</div>`
                    : '';
                const memoHtml = item.memo ? `<div style="font-size: 11px; color: #888; margin-top: 2px;">📝 ${item.memo}</div>` : '';

                const row = document.createElement('div');
                row.style = "padding: 10px; border-bottom: 1px solid #eee; display: flex; justify-content: space-between; align-items: center; gap: 8px; background: #fafafa; border-radius: 6px; margin-bottom: 6px;";
                row.innerHTML = `
                    <div style="flex: 1; min-width: 0;">
                        <div style="font-size: 11.5px; color: #888; margin-bottom: 3px;">${item.date} ${badgeHtml}</div>
                        <div style="margin-bottom: 2px;"><strong>${item.merchant}</strong></div>
                        <div style="font-size: 12px; color: #666;">[${item.category || '기타'}]</div>
                        ${memoHtml}
                    </div>
                    <div style="display: flex; align-items: center; gap: 5px; flex-shrink: 0;">
                        <div style="text-align: right;">
                            ${amountHtml}
                            ${balanceHtml}
                        </div>
                        <button onclick="openCopyTransactionModal('${item.id}')" style="width: auto; padding: 5px 8px; background-color: #1565c0; font-size: 11px; margin-top: 0; color: white; border: none; border-radius: 4px; white-space: nowrap;">복사</button>
                        <button onclick="editFromCalendar('${item.id}')" style="width: auto; padding: 5px 8px; background-color: #f57c00; font-size: 11px; margin-top: 0; color: white; border: none; border-radius: 4px; white-space: nowrap;">수정</button>
                    </div>
                `;
                list.appendChild(row);
            });
        }

        const targetAsset = assetId !== 'unlinked' ? allAssets.find(a => a.id === assetId) : null;
        const balanceHeader = targetAsset
            ? `<div style="width: 100%; text-align: center; font-size: 13px; color: #1b5e20; margin-bottom: 6px; padding-bottom: 6px; border-bottom: 1px dashed #c8e6c9;">💰 현재 잔액: <strong>${Number(targetAsset.amount).toLocaleString()}원</strong></div>`
            : '';
        summary.style.flexWrap = 'wrap';
        summary.innerHTML = `
            ${balanceHeader}
            <span style="color: #1976d2;">📈 수입: +${totalIncome.toLocaleString()}원</span>
            <span style="color: #d32f2f;">📉 지출: -${totalExpense.toLocaleString()}원</span>
        `;

        addBtn.style.display = 'none';
        modal.style.display = 'flex';
        history.pushState({ section: currentSection, modal: true }, '');
    }

    function openCalendarModal(dateStr) {
        const modal = document.getElementById('calendar-modal');
        const title = document.getElementById('modal-date-title');
        const summary = document.getElementById('modal-day-summary');
        const list = document.getElementById('modal-day-list');
        const addBtn = document.getElementById('modal-add-btn');

        const parts = dateStr.split('-');
        title.innerText = `📅 ${parts[0]}년 ${Number(parts[1])}월 ${Number(parts[2])}일 상세 내역`;

        const dayItems = allPayments.filter(p => p.date === dateStr);
        let dayIncome = 0;
        let dayExpense = 0;

        list.innerHTML = '';
        if (dayItems.length === 0) {
            list.innerHTML = '<div style="text-align: center; color: #888; padding: 30px 10px; font-size: 14px;">이 날짜에 기록된 수입/지출 내역이 없습니다.</div>';
        } else {
            dayItems.forEach(item => {
                const amt = Number(item.amount) || 0;
                let amountHtml = '';
                let badgeHtml = '';
                if (item.type === 'income') {
                    dayIncome += amt;
                    amountHtml = `<strong style="color: #1976d2;">+ ${amt.toLocaleString()}원</strong>`;
                    badgeHtml = `<span style="background: #e3f2fd; color: #1976d2; padding: 2px 6px; border-radius: 4px; font-size: 11px;">수입</span>`;
                } else if (item.type === 'transfer') {
                    amountHtml = `<strong style="color: #757575;">${amt.toLocaleString()}원</strong>`;
                    badgeHtml = `<span style="background: #eeeeee; color: #757575; padding: 2px 6px; border-radius: 4px; font-size: 11px;">이체</span>`;
                } else {
                    dayExpense += amt;
                    amountHtml = `<strong style="color: #d32f2f;">- ${amt.toLocaleString()}원</strong>`;
                    badgeHtml = `<span style="background: #ffebee; color: #d32f2f; padding: 2px 6px; border-radius: 4px; font-size: 11px;">지출</span>`;
                }

                let linkedStr = '';
                if (item.linkedAssetId) {
                    const asset = allAssets.find(a => a.id === item.linkedAssetId);
                    if (asset) {
                        const balMap = buildAssetBalanceMap(asset.id);
                        const postBal = balMap[item.id] !== undefined ? balMap[item.id] : asset.amount;
                        linkedStr = ` · 🔗 ${getOwnerBadgeHTML(asset.owner)}${asset.name} (잔액 ${Number(postBal).toLocaleString()}원)`;
                    }
                } else if (item.type === 'transfer' && (item.fromAssetId || item.toAssetId)) {
                    const fromAsset = item.fromAssetId ? allAssets.find(a => a.id === item.fromAssetId) : null;
                    const toAsset = item.toAssetId ? allAssets.find(a => a.id === item.toAssetId) : null;
                    const parts = [];
                    if (fromAsset) {
                        const b = buildAssetBalanceMap(fromAsset.id)[item.id] ?? fromAsset.amount;
                        parts.push(`${fromAsset.name} 잔액 ${Number(b).toLocaleString()}원`);
                    }
                    if (toAsset) {
                        const b = buildAssetBalanceMap(toAsset.id)[item.id] ?? toAsset.amount;
                        parts.push(`${toAsset.name} 잔액 ${Number(b).toLocaleString()}원`);
                    }
                    if (parts.length > 0) linkedStr = ` · 🔗 ${parts.join(' / ')}`;
                }
                if (item.type !== 'transfer') {
                    linkedStr += ` <button type="button" onclick="openCopyTransactionModal('${item.id}')" style="width: auto; padding: 2px 7px; margin: 0 0 0 5px; background-color: #e3f2fd; color: #1565c0; border: 1px solid #90caf9; font-size: 11px; font-weight: 700; border-radius: 4px; vertical-align: middle;">📋 복사</button>`;
                }

                const editBtnHtml = item.type !== 'transfer'
                    ? `<button onclick="editFromCalendar('${item.id}')" style="width: auto; padding: 5px 10px; background-color: #f57c00; font-size: 11px; margin-top: 0; color: white; border: none; border-radius: 4px; white-space: nowrap;">수정</button>`
                    : '';

                const row = document.createElement('div');
                row.style = "padding: 10px; border-bottom: 1px solid #eee; display: flex; justify-content: space-between; align-items: center; gap: 8px; background: #fafafa; border-radius: 6px; margin-bottom: 6px;";
                row.innerHTML = `
                    <div style="flex: 1; min-width: 0;">
                        <div style="margin-bottom: 3px;">${badgeHtml} <strong>${item.merchant}</strong></div>
                        <div style="font-size: 12px; color: #666; display: flex; align-items: center; flex-wrap: wrap;">[${item.category || '기타'}]${linkedStr}</div>
                    </div>
                    <div style="display: flex; align-items: center; gap: 6px; flex-shrink: 0;">
                        ${amountHtml}
                        ${editBtnHtml}
                    </div>
                `;
                list.appendChild(row);
            });
        }

        summary.innerHTML = `
            <span style="color: #1976d2;">📈 수입: +${dayIncome.toLocaleString()}원</span>
            <span style="color: #d32f2f;">📉 지출: -${dayExpense.toLocaleString()}원</span>
        `;

        addBtn.style.display = 'block';
        addBtn.onclick = () => addRecordForDate(dateStr);
        modal.style.display = 'flex';
        history.pushState({ section: currentSection, modal: true }, '');
    }

    function closeCalendarModal() {
        document.getElementById('calendar-modal').style.display = 'none';
        if (history.state && history.state.modal) {
            history.replaceState({ section: currentSection }, '');
        }
    }

    function addRecordForDate(dateStr) {
        closeCalendarModal();
        cancelEdit();
        showSection('ledger');
        document.getElementById('date').value = dateStr;
        const inputBox = document.getElementById('ledger-input-box');
        if (inputBox) inputBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function editFromCalendar(id) {
        closeCalendarModal();
        showSection('ledger');
        editDataById(id);
    }

    function setCategoryFilter(category) {
        if (currentCategoryFilter === category) currentCategoryFilter = null; else currentCategoryFilter = category;
        renderList();
    }

    function exportExcel() {
        try {
            const filterMonth = document.getElementById("filter-month").value;
            let csv = '날짜,구분,결제처,금액,항목,메모\n';
            let exportCount = 0;
            allPayments.forEach((data) => {
                if (filterMonth && !data.date.startsWith(filterMonth)) return;
                const catName = data.category || '기타';
                if (currentCategoryFilter && catName !== currentCategoryFilter) return;
                const typeStr = data.type === 'income' ? '수입' : (data.type === 'transfer' ? '이체' : '지출');
                const memoStr = data.memo || '';
                csv += `${data.date},${typeStr},${data.merchant},${data.amount},${catName},${memoStr}\n`;
                exportCount++;
            });
            if (exportCount === 0) { alert("저장할 결제 내역이 없습니다."); return; }
            const blob = new Blob(["\uFEFF" + csv], { type: 'text/csv;charset=utf-8;' });
            const link = document.createElement("a");
            link.href = URL.createObjectURL(blob);
            let fileName = filterMonth ? `우리집_가계부_${filterMonth}` : "우리집_가계부_전체";
            if (currentCategoryFilter) fileName += `_${currentCategoryFilter}`;
            link.download = fileName + ".csv"; document.body.appendChild(link); link.click(); document.body.removeChild(link);
        } catch (error) { alert("저장 중 오류가 발생했습니다."); }
    }

    function renderList() {
        const listContainer = document.getElementById("payment-list");
        const summaryBox = document.getElementById("summary-box");
        const filterMonth = document.getElementById("filter-month").value;
        const searchInput = document.getElementById("search-keyword");
        const keyword = searchInput ? searchInput.value.trim().toLowerCase() : '';
        if (!listContainer || !summaryBox) return;
        
        listContainer.innerHTML = "";
        let totalExpense = 0; let totalIncome = 0; let expenseSums = {}; let incomeSums = {};
        
        allPayments.forEach((data) => {
            if (filterMonth && !data.date.startsWith(filterMonth)) return;
            const amountNum = Number(data.amount) || 0; const catName = data.category || '기타';
            if (data.type === 'expense') { totalExpense += amountNum; if (expenseSums[catName]) expenseSums[catName] += amountNum; else expenseSums[catName] = amountNum; } 
            else if (data.type === 'income') { totalIncome += amountNum; if (incomeSums[catName]) incomeSums[catName] += amountNum; else incomeSums[catName] = amountNum; }
        });

        const displayMonth = filterMonth ? filterMonth.split('-')[1] + '월' : '전체';

        // 목표 예산 게이지 HTML 생성
        let budgetHTML = '';
        if (filterMonth) {
            if (monthlyBudget > 0) {
                const pct = Math.round((totalExpense / monthlyBudget) * 100);
                const barWidth = Math.min(pct, 100);
                const remain = monthlyBudget - totalExpense;
                let barColor = '#4caf50';
                if (pct >= 100) barColor = '#d32f2f';
                else if (pct >= 75) barColor = '#ff9800';

                const remainText = remain >= 0 
                    ? `<span style="color: #2e7d32;">남은 예산: <strong>${remain.toLocaleString()}원</strong></span>`
                    : `<span style="color: #d32f2f;">🚨 예산 초과: <strong>${remain.toLocaleString()}원</strong></span>`;

                budgetHTML = `
                    <div class="budget-box">
                        <div style="display: flex; justify-content: space-between; align-items: center; font-size: 13px;">
                            <span>🎯 ${displayMonth} 목표 예산: <strong>${monthlyBudget.toLocaleString()}원</strong></span>
                            <button onclick="setMonthlyBudget()" style="width: auto; padding: 3px 8px; margin: 0; background: #81c784; font-size: 11px;">수정</button>
                        </div>
                        <div class="budget-bar-bg">
                            <div class="budget-bar-fill" style="width: ${barWidth}%; background-color: ${barColor};"></div>
                        </div>
                        <div style="display: flex; justify-content: space-between; font-size: 12px;">
                            <span style="color: ${barColor}; font-weight: bold;">사용률 ${pct}%</span>
                            ${remainText}
                        </div>
                    </div>
                `;
            } else {
                budgetHTML = `
                    <div style="margin-bottom: 12px; text-align: right;">
                        <button onclick="setMonthlyBudget()" style="width: auto; padding: 5px 10px; margin: 0; background: #66bb6a; font-size: 12px;">🎯 한 달 목표 예산 설정하기</button>
                    </div>
                `;
            }
        }

        let summaryHTML = `${budgetHTML}<div style="font-size: 1.05em; font-weight: bold; margin-bottom: 15px; display: flex; justify-content: space-between; align-items: center;">
            <div style="display:flex; flex-direction:column; gap:5px;"><span style="color: #1976d2;">📈 ${displayMonth} 수입: ${totalIncome.toLocaleString()}원</span><span style="color: #d32f2f;">📉 ${displayMonth} 지출: ${totalExpense.toLocaleString()}원</span></div>
            ${currentCategoryFilter ? `<button onclick="setCategoryFilter(null)" style="background: #bdbdbd; border: none; padding: 4px 8px; border-radius: 4px; font-size: 12px; color: white; margin:0; width: auto;">필터 해제 ✕</button>` : ''}
        </div><div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px;">`;
        
        for (const [cat, sum] of Object.entries(incomeSums)) {
            const isSelected = currentCategoryFilter === cat;
            const bg = isSelected ? '#1976d2' : '#ffffff'; const color = isSelected ? '#ffffff' : '#1976d2'; const border = isSelected ? '#1976d2' : '#90caf9';
            summaryHTML += `<button onclick="setCategoryFilter('${cat}')" style="background: ${bg}; padding: 8px 10px; border-radius: 10px; border: 1px solid ${border}; font-size: 0.85em; color: ${color}; transition: 0.2s; margin:0; display: flex; justify-content: space-between; align-items: center; width: 100%; box-sizing: border-box; word-break: keep-all;"><span>(수) ${cat}</span><strong>${sum.toLocaleString()}원</strong></button>`;
        }
        for (const [cat, sum] of Object.entries(expenseSums)) {
            const isSelected = currentCategoryFilter === cat;
            const bg = isSelected ? '#d32f2f' : '#ffffff'; const color = isSelected ? '#ffffff' : '#d32f2f'; const border = isSelected ? '#d32f2f' : '#ef9a9a';
            summaryHTML += `<button onclick="setCategoryFilter('${cat}')" style="background: ${bg}; padding: 8px 10px; border-radius: 10px; border: 1px solid ${border}; font-size: 0.85em; color: ${color}; transition: 0.2s; margin:0; display: flex; justify-content: space-between; align-items: center; width: 100%; box-sizing: border-box; word-break: keep-all;"><span>(지) ${cat}</span><strong>${sum.toLocaleString()}원</strong></button>`;
        }
        summaryHTML += `</div>`;
        summaryBox.innerHTML = summaryHTML;

        const moreContainer = document.getElementById("payment-list-more");
        const matchedItems = [];

        allPayments.forEach((data) => {
            if (filterMonth && !data.date.startsWith(filterMonth)) return;
            const catName = data.category || '기타';
            if (currentCategoryFilter && catName !== currentCategoryFilter) return;

            if (keyword !== '') {
                const mText = (data.merchant || '').toLowerCase();
                const cText = catName.toLowerCase();
                const memoText = (data.memo || '').toLowerCase();
                if (!mText.includes(keyword) && !cText.includes(keyword) && !memoText.includes(keyword)) return;
            }
            matchedItems.push(data);
        });

        // 날짜 최신순으로 정렬하되, 같은 날짜 내에서는 입력한 시간(timestamp) 최신순으로 정렬
        const getInputTime = (item) => {
            const ts = item.timestamp;
            if (ts === null) return Number.MAX_SAFE_INTEGER;
            if (!ts) return 0;
            if (typeof ts === 'number') return ts;
            if (typeof ts.toMillis === 'function') return ts.toMillis();
            if (typeof ts.seconds === 'number') return ts.seconds * 1000 + Math.floor((ts.nanoseconds || 0) / 1000000);
            return 0;
        };
        matchedItems.sort((a, b) => {
            const dateDiff = (b.date || '').localeCompare(a.date || '');
            if (dateDiff !== 0) return dateDiff;
            return getInputTime(b) - getInputTime(a);
        });

        if (matchedItems.length === 0) {
            listContainer.innerHTML = `<div style="text-align: center; color: #888; padding: 25px 10px; font-size: 14px;">표시할 내역이 없습니다.</div>`;
            if (moreContainer) moreContainer.innerHTML = '';
            return;
        }

        const PREVIEW_LIMIT = 5;
        const visibleItems = window.isPaymentListExpanded ? matchedItems : matchedItems.slice(0, PREVIEW_LIMIT);

        visibleItems.forEach((data) => {
            const catName = data.category || '기타';
            const amountNum = Number(data.amount) || 0;
            let amountStr = ''; let typeTag = '';
            
            if (data.type === 'income') { amountStr = `<strong style="color: #1976d2;">+ ${amountNum.toLocaleString()}원</strong>`; typeTag = `<span style="background: #e3f2fd; color: #1976d2; padding: 2px 6px; border-radius: 4px; font-size: 11px; margin-left: 5px;">수입</span>`; } 
            else if (data.type === 'transfer') { amountStr = `<strong style="color: #757575;">${amountNum.toLocaleString()}원 이동</strong>`; typeTag = `<span style="background: #eeeeee; color: #757575; padding: 2px 6px; border-radius: 4px; font-size: 11px; margin-left: 5px;">이체</span>`; } 
            else { amountStr = `<strong style="color: #d32f2f;">- ${amountNum.toLocaleString()}원</strong>`; typeTag = `<span style="background: #ffebee; color: #d32f2f; padding: 2px 6px; border-radius: 4px; font-size: 11px; margin-left: 5px;">지출</span>`; }
            
            const memoHtml = data.memo ? `<div style="font-size: 0.85em; color: #757575; margin-top: 5px;">📝 메모: ${data.memo}</div>` : '';
            let linkedAssetStr = '';
            if (data.linkedAssetId) {
                const targetAsset = allAssets.find(a => a.id === data.linkedAssetId);
                const linkedAssetName = targetAsset?.name || '알 수 없음';
                const ownerBadge = targetAsset ? getOwnerBadgeHTML(targetAsset.owner) : '';
                let balanceStr = '';
                if (targetAsset) {
                    const postBal = buildAssetBalanceMap(targetAsset.id)[data.id] ?? targetAsset.amount;
                    balanceStr = ` · 잔액 ${Number(postBal).toLocaleString()}원`;
                }
                linkedAssetStr = ` (🔗 ${ownerBadge}${linkedAssetName}${balanceStr})`;
            } else if (data.type === 'transfer' && (data.fromAssetId || data.toAssetId)) {
                const fromAsset = data.fromAssetId ? allAssets.find(a => a.id === data.fromAssetId) : null;
                const toAsset = data.toAssetId ? allAssets.find(a => a.id === data.toAssetId) : null;
                const parts = [];
                if (fromAsset) {
                    const b = buildAssetBalanceMap(fromAsset.id)[data.id] ?? fromAsset.amount;
                    parts.push(`${fromAsset.name} 잔액 ${Number(b).toLocaleString()}원`);
                }
                if (toAsset) {
                    const b = buildAssetBalanceMap(toAsset.id)[data.id] ?? toAsset.amount;
                    parts.push(`${toAsset.name} 잔액 ${Number(b).toLocaleString()}원`);
                }
                if (parts.length > 0) linkedAssetStr = ` (🔗 ${parts.join(' / ')})`;
            }

            const copyBtnHtml = data.type !== 'transfer'
                ? ` <button type="button" onclick="openCopyTransactionModal('${data.id}')" style="width: auto; padding: 2px 7px; margin: 0 0 0 6px; background-color: #e3f2fd; color: #1565c0; border: 1px solid #90caf9; font-size: 11px; font-weight: 700; border-radius: 4px; vertical-align: middle;">📋 복사</button>`
                : '';

            const listItem = document.createElement("div");
            listItem.style = "padding: 12px; border-bottom: 1px solid #e0e0e0; margin-bottom: 8px; background: #fafafa; border-radius: 8px; display: flex; justify-content: space-between; align-items: center;";
            listItem.innerHTML = `
                <div style="flex: 1;">
                    <div style="font-size: 0.85em; color: #888; margin-bottom: 4px;">${data.date} ${typeTag}${copyBtnHtml}</div>
                    <div style="font-size: 1.05em; margin-bottom: 4px;"><strong>${data.merchant}</strong> - ${amountStr}</div>
                    <div style="font-size: 0.9em; color: #555; display: flex; align-items: center; flex-wrap: wrap;">[항목] ${catName}${linkedAssetStr}</div>
                    ${memoHtml}
                </div>
                <div style="display: flex; gap: 5px; flex-direction: column;">
                    ${data.type !== 'transfer' ? `<button onclick="editDataById('${data.id}')" style="width: auto; padding: 6px 12px; background-color: #f57c00; font-size: 12px; margin-top: 0; color: white; border: none; border-radius: 4px;">수정</button>` : ''}
                    <button onclick="deletePaymentItem('${data.id}')" style="width: auto; padding: 6px 12px; background-color: #d32f2f; font-size: 12px; margin-top: 0; color: white; border: none; border-radius: 4px;">삭제</button>
                </div>
            `;
            listContainer.appendChild(listItem);
        });

        if (moreContainer) {
            if (matchedItems.length <= PREVIEW_LIMIT) {
                moreContainer.innerHTML = '';
            } else if (window.isPaymentListExpanded) {
                moreContainer.innerHTML = `<button type="button" onclick="window.isPaymentListExpanded = false; renderList();" style="background-color: #f2f4f6; color: #333d4b; border: 1px solid #d9dfe6; font-size: 13.5px; padding: 11px; margin-top: 2px;">🔼 결제 목록 접기 (최근 ${PREVIEW_LIMIT}건만 보기)</button>`;
            } else {
                const remainCount = matchedItems.length - PREVIEW_LIMIT;
                moreContainer.innerHTML = `<button type="button" onclick="window.isPaymentListExpanded = true; renderList();" style="background-color: #f1f8e9; color: #1b5e20; border: 1px solid #a5d6a7; font-size: 13.5px; padding: 11px; margin-top: 2px;">🔽 결제 목록 더보기 (+${remainCount}건 더 보기 · 총 ${matchedItems.length}건)</button>`;
            }
        }
    }
function getPaymentTimeMs(item) {
        const ts = item.timestamp;
        if (ts === null) return Number.MAX_SAFE_INTEGER;
        if (!ts) return 0;
        if (typeof ts === 'number') return ts;
        if (typeof ts.toMillis === 'function') return ts.toMillis();
        if (typeof ts.seconds === 'number') return ts.seconds * 1000 + Math.floor((ts.nanoseconds || 0) / 1000000);
        return 0;
    }

    function buildAssetBalanceMap(assetId) {
        const asset = allAssets.find(a => a.id === assetId);
        if (!asset) return {};

        const related = allPayments.filter(p => {
            if (p.type === 'transfer') {
                return p.fromAssetId === assetId || p.toAssetId === assetId;
            }
            return p.linkedAssetId === assetId;
        });

        related.sort((a, b) => {
            const dateDiff = (b.date || '').localeCompare(a.date || '');
            if (dateDiff !== 0) return dateDiff;
            return getPaymentTimeMs(b) - getPaymentTimeMs(a);
        });

        let runningBal = Number(asset.amount) || 0;
        const balanceMap = {};

        related.forEach(p => {
            balanceMap[p.id] = runningBal;
            const amt = Number(p.amount) || 0;
            if (p.type === 'transfer') {
                if (p.toAssetId === assetId) runningBal -= amt;
                if (p.fromAssetId === assetId) runningBal += amt;
            } else if (p.type === 'income') {
                runningBal -= amt;
            } else {
                runningBal += amt;
            }
        });

        return balanceMap;
    }
