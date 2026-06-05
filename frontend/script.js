let currentQuestions = [];
let currentIndex = 0;
let activeQuizKey = '';
let currentUsername = '';
let answered = false;
let currentOrderIndices = [];
const api_endpoint = "https://chill-quiz-app.onrender.com";

// Kiểm tra trạng thái Đăng nhập khi mở trang
function checkAuth() {
	const savedUser = localStorage.getItem('quiz_current_user');
	if (savedUser && savedUser.trim() !== '') {
		currentUsername = savedUser.trim();
		document.getElementById('display-username').innerText = currentUsername;
		document.getElementById('user-profile').classList.remove('hidden');
		document.getElementById('user-profile').classList.add('flex');
		document.getElementById('login-view').classList.add('hidden');
		document.getElementById('menu-view').classList.remove('hidden');
		loadMenu();
	} else {
		document.getElementById('user-profile').classList.add('hidden');
		document.getElementById('login-view').classList.remove('hidden');
		document.getElementById('menu-view').classList.add('hidden');
		document.getElementById('quiz-view').classList.add('hidden');
	}
}

function login() {
	const userInp = document.getElementById('username-input').value.trim();
	if(!userInp) {
		alert("Vui lòng điền Username để hệ thống phân biệt dữ liệu!");
		return;
	}
	localStorage.setItem('quiz_current_user', userInp);
	checkAuth();
}

function logout() {
	if(confirm("Bạn có muốn đổi tài khoản không? (Tiến độ của tài khoản cũ vẫn được giữ nguyên)")) {
		localStorage.removeItem('quiz_current_user');
		checkAuth();
	}
}

// Load menu các file quiz
async function loadMenu() {
	const res = await fetch(api_endpoint + '/api/quizzes');
	const files = await res.json();
	const container = document.getElementById('quiz-list');
	container.innerHTML = '';
	
	if(files.length === 0) {
		container.innerHTML = '<p class="text-center text-gray-400">Không tìm thấy file nào trong thư mục /quizzes</p>';
		return;
	}

	files.forEach(file => {
		const resumeBadge = '';
		
		const btn = document.createElement('div');
		btn.className =
			"btn btn-outline btn-block text-left justify-start h-auto p-3 md:p-4 font-medium text-sm md:text-base normal-case whitespace-normal";
		btn.onclick = () => startQuiz(file);
		btn.innerHTML = `
			<span class="font-medium max-w-md truncate">📄 ${file}</span>
			${resumeBadge}
		`;
		container.appendChild(btn);
	});
}

// Thuật toán xáo trộn Fisher-Yates
function shuffleArray(array) {
	let m = array.length, t, i;
	while (m) {
		i = Math.floor(Math.random() * m--);
		t = array[m];
		array[m] = array[i];
		array[i] = t;
	}
	return array;
}

// Bắt đầu làm Quiz (Xử lý Hoán vị cố định theo từng User)
async function startQuiz(quizName) {
	activeQuizKey = quizName;
	let url = api_endpoint + `/api/quizzes/${encodeURIComponent(quizName)}`;
	
	document.getElementById('quiz-list').innerHTML = '<div class="loading loading-dots loading-md mx-auto"></div>';
	
	try {
		const quizRes = await fetch(url);
		let rawQuestions = await quizRes.json();

		if (rawQuestions.length === 0) {
			alert("Bài quiz này không có câu hỏi nào!");
			showMenu();
			return;
		}

		const progressRes = await fetch(
			api_endpoint + `/api/progress/load?username=${encodeURIComponent(currentUsername)}&quiz_key=${encodeURIComponent(activeQuizKey)}`
		);

		let saved = null;

		if (progressRes.ok) {
			saved = await progressRes.json();
		}

		let orderIndices = [];

		if (
			saved &&
			saved.permutation &&
			saved.current_index < rawQuestions.length
		) {
			orderIndices = saved.permutation;
			currentIndex = saved.current_index;

			document.getElementById('quiz-title').innerText =
				`${quizName} (Tiếp tục)`;
		}
		else {
			orderIndices = [...Array(rawQuestions.length).keys()];
			orderIndices = shuffleArray(orderIndices);

			currentIndex = 0;

			document.getElementById('quiz-title').innerText =
				quizName;
		}

		currentOrderIndices = orderIndices;
		currentQuestions = orderIndices.map(i => rawQuestions[i]);

		document.getElementById('menu-view').classList.add('hidden');
		document.getElementById('quiz-view').classList.remove('hidden');

		await renderQuestion();
	}
	catch(e) {
		alert("Có lỗi khi tải dữ liệu bài học: " + e);
		showMenu();
	}
}

// Hiển thị câu hỏi
async function renderQuestion() {
	answered = false;
	if(currentIndex >= currentQuestions.length) {
		alert("🎉 Bạn đã hoàn thành toàn bộ hoán vị của bộ câu hỏi này!");

		await fetch(
			api_endpoint + `/api/progress?username=${encodeURIComponent(currentUsername)}&quiz_key=${encodeURIComponent(activeQuizKey)}`,
			{
				method: "DELETE"
			}
		);

		showMenu();
		return;
	}

	const q = currentQuestions[currentIndex];
	
	// Cập nhật thanh Progress
	const total = currentQuestions.length;
	const currentNumber = currentIndex + 1;
	const pct = Math.round((currentNumber / total) * 100);
	document.getElementById('progress-text').innerText = `Câu hỏi ${currentNumber}/${total}`;
	document.getElementById('progress-percent').innerText = `${pct}%`;
	document.getElementById('quiz-progress').value = currentNumber;
	document.getElementById('quiz-progress').max = total;

	// Nội dung câu hỏi
	document.getElementById('question-text').innerText = q.question;
	
	// Đổ các lựa chọn đáp án
	const container = document.getElementById('options-container');
	container.innerHTML = '';
	document.getElementById('next-btn').disabled = true;

	if(!q.options || q.options.length === 0) {
		const div = document.createElement('div');
		div.className = "alert alert-warning text-sm shadow";
		div.innerText = "Câu hỏi tự luận hoặc thiếu lựa chọn. Bấm xem đáp án đúng.";
		container.appendChild(div);
		
		const revealBtn = document.createElement('button');
		revealBtn.className = "btn btn-outline btn-accent mt-2";
		revealBtn.innerText = "Xem Đáp An Đúng";
		revealBtn.onclick = () => {
			div.className = "alert alert-success text-sm shadow font-semibold";
			div.innerText = "Đáp án đúng là: " + q.answer;
			document.getElementById('next-btn').disabled = false;
		};
		container.appendChild(revealBtn);
	} else {
		q.options.forEach(opt => {
			const btn = document.createElement('button');
			btn.className = "btn btn-outline btn-block text-left justify-start h-auto p-4 font-medium text-sm border-gray-300 normal-case";
			btn.innerText = opt;
			btn.onclick = () => selectAnswer(btn, opt, q.answer);
			container.appendChild(btn);
		});
	}
}

// Xử lý khi click vào đáp án
function selectAnswer(selectedBtn, chosenText, correctText) {
	const container = document.getElementById('options-container');
	const buttons = container.getElementsByTagName('button');
	
	if(answered) return;
	answered = true;
	
	for(let btn of buttons) {
		if(btn.innerText === correctText) {
			btn.classList.remove('btn-outline');
			btn.classList.add('btn-success', 'text-white');
		}
	}

	if(chosenText !== correctText) {
		selectedBtn.classList.remove('btn-outline');
		selectedBtn.classList.add('btn-error', 'text-white');
	}

	document.getElementById('next-btn').disabled = false;
}

async function saveProgress() {
	const res = await fetch(api_endpoint + "/api/progress/save", {
		method: "POST",
		headers: {
			"Content-Type": "application/json"
		},
		body: JSON.stringify({
			username: currentUsername,
			quiz_key: activeQuizKey,
			current_index: currentIndex,
			permutation: currentOrderIndices
		})
	});

	if (!res.ok) {
		throw new Error("Save progress failed");
	}
}

async function nextQuestion() {
	currentIndex++;
	if (currentIndex >= currentQuestions.length) {
		await renderQuestion();
		return;
	}
	await saveProgress();
	await renderQuestion();
}

async function exitMidway() {
	await saveProgress();
	showMenu();
}

function showMenu() {
	document.getElementById('quiz-view').classList.add('hidden');
	document.getElementById('menu-view').classList.remove('hidden');
	loadMenu();
}

// Chạy kiểm tra Auth khi khởi động ứng dụng
checkAuth();