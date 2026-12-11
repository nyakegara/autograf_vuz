async function request(path, options = {}) {
  const response = await fetch(path, {credentials: 'same-origin', ...options});
  const data = await response.json();
  if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Проверьте введённые данные');
  return data;
}
const login = document.querySelector('#login-form');
const register = document.querySelector('#register-form');
for (const [form, path] of [[login, '/api/login'], [register, '/api/register']]) {
  if (!form) continue;
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const status = form.querySelector('.form-status');
    const fields = Object.fromEntries(new FormData(form));
    status.textContent = 'Подождите...';
    try {
      await request(path, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(fields)});
      if (path === '/api/register') await request('/api/login', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({email: fields.email, password: fields.password})});
      location.href = 'account.html';
    } catch (error) { status.textContent = error.message; }
  });
}
async function loadAccount() {
  if (!document.querySelector('#account-name')) return;
  try {
    const user = await request('/api/me');
    document.querySelector('#account-name').textContent = user.name;
    document.querySelector('#account-email').textContent = user.email;
    const inquiries = await request('/api/inquiries');
    const list = document.querySelector('#inquiries-list');
    if (!inquiries.length) { list.textContent = 'Вы ещё не оставляли обращений.'; return; }
    for (const inquiry of inquiries) {
      const article = document.createElement('article');
      article.className = 'inquiry';
      const date = document.createElement('time');
      date.textContent = new Date(inquiry.created_at).toLocaleDateString('ru-RU');
      const message = document.createElement('p');
      message.textContent = inquiry.message;
      article.append(date, message);
      list.append(article);
    }
  } catch { location.href = 'auth.html'; }
}
loadAccount();
document.querySelector('#logout')?.addEventListener('click', async () => { await request('/api/logout', {method: 'POST'}); location.href = 'auth.html'; });
