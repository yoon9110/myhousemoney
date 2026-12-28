    const firebaseConfig = {
        apiKey: "AIzaSyDDIfxfay3hphtjDCkR6tR5fH_ubup6BsY",
        authDomain: "myhousemoney-14c01.firebaseapp.com",
        projectId: "myhousemoney-14c01",
        storageBucket: "myhousemoney-14c01.firebasestorage.app",
        messagingSenderId: "208634328082",
        appId: "1:208634328082:web:a793e5d3fdd6838e1994cb"
    };

    firebase.initializeApp(firebaseConfig);
    const auth = firebase.auth();
    const db = firebase.firestore();

    let currentUserUid = null; 
    let unsubPayments = null;
    let unsubAssets = null;
    let unsubRoutes = null;
    let unsubFixed = null;
    let unsubFixedTransfers = null;
    let unsubBudget = null;
    let unsubScheduled = null;

    let editingId = null;
    let allPayments = []; 
    let currentCategoryFilter = null; 
    let editingAssetId = null; 
    let allAssets = []; 
    let favoriteRoutes = []; 
    let fixedExpenses = [];
    let fixedTransfers = [];
    let scheduledExpenses = [];
    let monthlyBudget = 0;
    let geminiApiKey = localStorage.getItem('gemini_api_key') || '';
    const LAST_LINKED_ASSET_KEY = 'last_linked_asset_id';
    let lastSelectedLinkedAssetId = localStorage.getItem(LAST_LINKED_ASSET_KEY) || '';
    let unsubAiConfig = null;
    let isAssetsLoaded = false;
    let isScheduledLoaded = false;
    let selectedHistoryAssetId = null;

    let currentCalYear = new Date().getFullYear();
    let currentCalMonth = new Date().getMonth();

    function formatLocalDate(d) {
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        return `${yyyy}-${mm}-${dd}`;
    }

    const today = new Date();
    document.getElementById('date').value = formatLocalDate(today);
    document.getElementById('transfer-date').value = formatLocalDate(today);
    document.getElementById('filter-month').value = formatLocalDate(today).substring(0, 7);

    // 기본 조회 기간을 이번 달로 초기화
    (function initHistoryDates() {
        const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
        const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0);
        document.getElementById('history-start-date').value = formatLocalDate(firstDay);
        document.getElementById('history-end-date').value = formatLocalDate(lastDay);
    })();

    let currentSection = 'home';

    function showSection(section, isPopState = false) {
        const homeHub = document.getElementById('home-hub-section');
        const tabContainer = document.getElementById('main-tab-container');
        const tabs = ['ledger', 'ai-capture', 'summary', 'transfer', 'calendar', 'asset', 'asset-history'];

        if (!isPopState && currentSection !== section) {
            history.pushState({ section: section }, '');
        }
        currentSection = section;

        tabs.forEach(t => {
            const btn = document.getElementById('btn-' + t);
            if (btn) { btn.style.backgroundColor = '#e8f5e9'; btn.style.color = '#2e7d32'; }
            const sec = document.getElementById(t + '-section');
            if (sec) sec.style.display = 'none';
        });

        if (section === 'home') {
            if (homeHub) homeHub.style.display = 'block';
            if (tabContainer) tabContainer.style.display = 'none';
            window.scrollTo(0, 0);
            return;
        }

        if (homeHub) homeHub.style.display = 'none';
        if (tabContainer) tabContainer.style.display = 'flex';

        const activeBtn = document.getElementById('btn-' + section);
        if (activeBtn) { activeBtn.style.backgroundColor = '#2e7d32'; activeBtn.style.color = 'white'; }
        const activeSec = document.getElementById(section + '-section');
        if (activeSec) activeSec.style.display = 'block';

        if (section === 'summary') renderList();
        if (section === 'calendar') renderCalendar();
        if (section === 'asset-history') renderAssetHistorySection();
        window.scrollTo(0, 0);
    }

    window.addEventListener('popstate', (event) => {
        const fixedModal = document.getElementById('fixed-expense-modal');
        if (fixedModal && fixedModal.style.display === 'flex') {
            fixedModal.style.display = 'none';
            return;
        }
        const modal = document.getElementById('calendar-modal');
        if (modal && modal.style.display === 'flex') {
            modal.style.display = 'none';
            return;
        }
        if (event.state && event.state.section) {
            showSection(event.state.section, true);
        } else if (currentUserUid) {
            showSection('home', true);
        }
    });

    // ==========================================
    // [모바일 좌우 스와이프 화면 전환 기능]
    // ==========================================
    (function initSwipeNavigation() {
        const swipeTabs = ['ledger', 'ai-capture', 'summary', 'transfer', 'calendar', 'asset', 'asset-history'];
        let touchStartX = 0;
        let touchStartY = 0;
        let isIgnoredTouch = false;

        document.addEventListener('touchstart', (e) => {
            if (e.touches.length !== 1) return;
            const touch = e.touches[0];
            touchStartX = touch.clientX;
            touchStartY = touch.clientY;

            const isEdge = touchStartX < 25 || touchStartX > window.innerWidth - 25;
            const isInteractive = e.target.closest('.drag-handle, input, select, textarea, .custom-asset-menu, .recent-dropdown');
            isIgnoredTouch = isEdge || Boolean(isInteractive);
        }, { passive: true });

        document.addEventListener('touchend', (e) => {
            if (isIgnoredTouch || e.changedTouches.length !== 1) return;
            if (!currentUserUid || currentSection === 'home') return;

            const modal = document.getElementById('calendar-modal');
            if (modal && modal.style.display === 'flex') return;

            const touch = e.changedTouches[0];
            const deltaX = touch.clientX - touchStartX;
            const deltaY = touch.clientY - touchStartY;

            if (Math.abs(deltaX) < 65 || Math.abs(deltaX) < Math.abs(deltaY) * 1.5) return;

            const currentIndex = swipeTabs.indexOf(currentSection);
            if (currentIndex === -1) return;

            if (deltaX < 0 && currentIndex < swipeTabs.length - 1) {
                showSection(swipeTabs[currentIndex + 1]);
            } else if (deltaX > 0 && currentIndex > 0) {
                showSection(swipeTabs[currentIndex - 1]);
            }
        }, { passive: true });
    })();

    // ==========================================
    // [비밀번호 찾기 기능]
    // ==========================================
    function resetPassword() {
        const email = document.getElementById('email').value;
        if (!email) {
            alert("비밀번호를 재설정할 이메일 주소를 입력칸에 먼저 적은 뒤 눌러주세요.");
            return;
        }
        
        auth.sendPasswordResetEmail(email).then(() => {
            alert("입력하신 이메일로 비밀번호 재설정 링크를 보냈습니다!\n이메일함을 확인하시고 새 비밀번호를 설정해주세요.");
        }).catch((error) => {
            alert("메일 전송 실패: 가입된 이메일인지 확인해주세요.\n(" + error.message + ")");
        });
    }

    // ==========================================
    // [회원가입, 로그인, 탈퇴 기능]
    // ==========================================
    function signup() {
        const email = document.getElementById('email').value;
        const pw = document.getElementById('pw').value;
        if(!email || !pw) { alert("이메일과 비밀번호를 입력해주세요."); return; }
        auth.createUserWithEmailAndPassword(email, pw).then((userCredential) => {
            alert("회원가입이 완료되었습니다! 가계부를 시작합니다.");
        }).catch((error) => { alert("회원가입 실패: " + error.message); });
    }

    function login() {
        const email = document.getElementById('email').value;
        const pw = document.getElementById('pw').value;
        if(!email || !pw) { alert("이메일과 비밀번호를 입력해주세요."); return; }
        auth.signInWithEmailAndPassword(email, pw).then(() => {
        }).catch((error) => { alert("이메일이나 비밀번호가 틀렸습니다!"); });
    }

    function googleLogin() {
        if (window.location.protocol === 'file:') {
            alert("구글 보안 정책상 내 컴퓨터 폴더에서 직접 연 파일(file://)에서는 구글 로그인 팝업이 열리지 않습니다.\n\n깃허브 인터넷 주소(https://yoon9110.github.io/myhousemoney/)나 안드로이드 앱에서 실행하면 바로 로그인됩니다!");
            return;
        }
        const provider = new firebase.auth.GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });
        auth.signInWithPopup(provider).catch((error) => {
            if (error.code === 'auth/popup-blocked' || error.code === 'auth/operation-not-supported-in-this-environment') {
                auth.signInWithRedirect(provider);
            } else if (error.code === 'auth/unauthorized-domain') {
                alert("파이어베이스 Authentication > 설정 > 승인된 도메인에 현재 주소를 추가해야 구글 로그인이 열립니다.");
            } else if (error.code !== 'auth/popup-closed-by-user' && error.code !== 'auth/cancelled-popup-request') {
                alert("구글 로그인 실패: " + error.message);
            }
        });
    }

    function logout() {
        auth.signOut().then(() => { window.location.reload(); });
    }

    async function deleteAccount() {
        if (!confirm("🚨 정말 탈퇴하시겠습니까?\n\n탈퇴 시 데이터베이스에 저장된 본인의 모든 결제 내역, 자산, 이체 구간 데이터가 영구적으로 삭제되며 절대 복구할 수 없습니다.")) {
            return;
        }
        
        const user = auth.currentUser;
        if (!user) return;

        try {
           const collections = ["가계부결제내역", "가계부자산목록", "가계부이체구간", "가계부고정지출", "가계부고정이체", "가계부지출예약", "가계부설정"];
            for (const colName of collections) {
                const snapshot = await getCol(colName).get();
                const batch = db.batch();
                snapshot.forEach(doc => {
                    batch.delete(doc.ref);
                });
                await batch.commit();
            }

            await user.delete();
            alert("모든 데이터가 안전하게 삭제되었으며 회원 탈퇴가 완료되었습니다.");
            window.location.reload();

        } catch (error) {
            if (error.code === 'auth/requires-recent-login') {
                alert("🔒 보안상의 이유로 탈퇴하려면 다시 한 번 로그인해야 합니다.\n확인을 누르면 로그아웃되니, 다시 로그인하신 직후에 탈퇴 버튼을 눌러주세요.");
                logout();
            } else {
                alert("회원 탈퇴 중 오류 발생: " + error.message);
            }
        }
    }

    auth.onAuthStateChanged((user) => {
        if (user) {
            currentUserUid = user.uid;
            document.getElementById('user-email-display').innerText = user.email;
            document.getElementById('login-screen').style.display = 'none';
            document.getElementById('app-screen').style.display = 'block';
            history.replaceState({ section: 'home' }, '');
            showSection('home', true); 
            initUserData(); 
        } else {
            document.getElementById('login-screen').style.display = 'block';
            document.getElementById('app-screen').style.display = 'none';
        }
    });

    function getCol(collectionName) {
        const sharedEmails = [
            'family@myhouse.com',
            'yoon911038@gmail.com',
            'sjh2296@gmail.com'
        ];
        const userEmail = (auth.currentUser && auth.currentUser.email)
            ? auth.currentUser.email.toLowerCase().trim()
            : '';

        if (sharedEmails.map(e => e.toLowerCase().trim()).includes(userEmail)) {
            return db.collection(collectionName);
        }
        return db.collection(collectionName + "_" + currentUserUid);
    }

    function initUserData() {
        if (unsubPayments) unsubPayments();
        unsubPayments = getCol("가계부결제내역").orderBy("date", "desc").onSnapshot((querySnapshot) => {
            allPayments = [];
            querySnapshot.forEach((doc) => { allPayments.push({ id: doc.id, ...doc.data() }); });
            renderList();
            renderCalendar();
            renderAssetHistorySection();
        });

        if (unsubAssets) unsubAssets();
        unsubAssets = getCol("가계부자산목록").orderBy("timestamp", "desc").onSnapshot((querySnapshot) => {
            allAssets = []; let bankTotal = 0; let investTotal = 0; let creditTotal = 0;
            let husbandTotal = 0; let wifeTotal = 0; let commonTotal = 0;
            querySnapshot.forEach((doc) => {
                const data = doc.data(); const amt = Number(data.amount) || 0; const isFav = data.isFavorite === true; 
                const owner = data.owner || 'common'; 
                allAssets.push({ id: doc.id, owner: owner, type: data.type, name: data.name, amount: amt, isFavorite: isFav, order: data.order, historyOrder: data.historyOrder, dropdownOrder: data.dropdownOrder, timestamp: data.timestamp || 0 });
                if (data.type === 'bank') bankTotal += amt; else if (data.type === 'invest') investTotal += amt; else if (data.type === 'credit') creditTotal += amt;
                if (owner === 'husband') husbandTotal += amt; else if (owner === 'wife') wifeTotal += amt; else commonTotal += amt;
            });
            allAssets.sort((a, b) => {
                const orderA = (a.order !== undefined && a.order !== null) ? Number(a.order) : Number.MAX_SAFE_INTEGER;
                const orderB = (b.order !== undefined && b.order !== null) ? Number(b.order) : Number.MAX_SAFE_INTEGER;
                if (orderA !== orderB) return orderA - orderB;
                return b.timestamp - a.timestamp;
            });
            isAssetsLoaded = true;
            updateAssetDropdowns();
            renderFavoriteRoutes();
            renderFixedTransfers();
            renderFixedExpenses();
            renderScheduledExpenses();
            renderList(); 
            renderAssetScreen(bankTotal, investTotal, creditTotal, husbandTotal, wifeTotal, commonTotal);
            renderAssetHistorySection();
            processDueScheduledExpenses();
            refreshCaptureAssetSelects();
        });

        const sortByOrder = (a, b) => {
            const oA = (a.order !== undefined && a.order !== null) ? Number(a.order) : Number.MAX_SAFE_INTEGER;
            const oB = (b.order !== undefined && b.order !== null) ? Number(b.order) : Number.MAX_SAFE_INTEGER;
            if (oA !== oB) return oA - oB;
            return (a.timestamp || 0) - (b.timestamp || 0);
        };

        if (unsubRoutes) unsubRoutes();
        unsubRoutes = getCol("가계부이체구간").orderBy("timestamp", "asc").onSnapshot((snapshot) => {
            favoriteRoutes = [];
            snapshot.forEach(doc => { favoriteRoutes.push({ id: doc.id, ...doc.data() }); });
            favoriteRoutes.sort(sortByOrder);
            renderFavoriteRoutes();
        });

        if (unsubFixedTransfers) unsubFixedTransfers();
        unsubFixedTransfers = getCol("가계부고정이체").orderBy("timestamp", "asc").onSnapshot((snapshot) => {
            fixedTransfers = [];
            snapshot.forEach(doc => { fixedTransfers.push({ id: doc.id, ...doc.data() }); });
            fixedTransfers.sort(sortByOrder);
            renderFixedTransfers();
        });

        if (unsubFixed) unsubFixed();
        unsubFixed = getCol("가계부고정지출").orderBy("timestamp", "asc").onSnapshot((snapshot) => {
            fixedExpenses = [];
            snapshot.forEach(doc => { fixedExpenses.push({ id: doc.id, ...doc.data() }); });
            fixedExpenses.sort(sortByOrder);
            renderFixedExpenses();
        });

       if (unsubBudget) unsubBudget();
        unsubBudget = getCol("가계부설정").doc("budget").onSnapshot((doc) => {
            monthlyBudget = doc.exists ? (Number(doc.data().monthlyBudget) || 0) : 0;
            renderList();
        });

        if (unsubAiConfig) unsubAiConfig();
        unsubAiConfig = getCol("가계부설정").doc("aiConfig").onSnapshot((doc) => {
            if (doc.exists && doc.data().apiKey) {
                geminiApiKey = doc.data().apiKey;
                localStorage.setItem('gemini_api_key', geminiApiKey);
            }
        });

        if (unsubScheduled) unsubScheduled();
        unsubScheduled = getCol("가계부지출예약").orderBy("nextDate", "asc").onSnapshot((snapshot) => {
            scheduledExpenses = [];
            snapshot.forEach(doc => { scheduledExpenses.push({ id: doc.id, ...doc.data() }); });
            isScheduledLoaded = true;
            renderScheduledExpenses();
            processDueScheduledExpenses();
        });
    }

