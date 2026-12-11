const filterForm = document.querySelector('#filter-form');

if (filterForm) {
  const cardsBox = document.querySelector('#catalog-cars');
  let cards = [...cardsBox.querySelectorAll('.car')];
  const budget = document.querySelector('#budget');
  const mileage = document.querySelector('#mileage');
  const year = document.querySelector('#year');
  const sort = document.querySelector('#sort');
  const nameSearch = document.querySelector('#catalog-search');
  const initialQuery = new URLSearchParams(location.search).get('q');
  if (nameSearch && initialQuery) nameSearch.value = initialQuery;

  let cars = cards.map(card => {
    const parts = card.querySelector('.car-meta').textContent.split('·');
    const priceText = card.querySelector('.price').textContent;
    return {
      card,
      year: Number(parts[0].trim()),
      mileage: Number(parts[1].replace(/\D/g, '')),
      price: Number(priceText.replace(/\D/g, ''))
    };
  });

  function updateCatalog(event) {
    if (event) event.preventDefault();
    document.querySelector('#budget-error').textContent = '';
    document.querySelector('#mileage-error').textContent = '';

    if (budget.value !== '' && Number(budget.value) <= 0) {
      document.querySelector('#budget-error').textContent = 'Введите сумму больше нуля.';
      return;
    }
    if (mileage.value !== '' && Number(mileage.value) < 0) {
      document.querySelector('#mileage-error').textContent = 'Пробег не может быть отрицательным.';
      return;
    }

    const visible = cars.filter(car =>
      (budget.value === '' || car.price <= Number(budget.value)) &&
      (mileage.value === '' || car.mileage <= Number(mileage.value)) &&
      (year.value === '' || car.year === Number(year.value)) &&
      (!nameSearch || car.card.querySelector('h3').textContent.toLowerCase().includes(nameSearch.value.trim().toLowerCase()))
    );

    if (sort.value === 'price') visible.sort((a, b) => a.price - b.price);
    if (sort.value === 'year') visible.sort((a, b) => b.year - a.year);

    cards.forEach(card => { card.hidden = true; });
    visible.forEach(car => {
      car.card.hidden = false;
      cardsBox.append(car.card);
    });
    document.querySelector('#result-count').textContent = `Найдено автомобилей: ${visible.length}`;
  }

  filterForm.addEventListener('submit', updateCatalog);
  sort.addEventListener('change', updateCatalog);
  if (nameSearch) nameSearch.addEventListener('input', updateCatalog);
  document.addEventListener('cars:updated', () => {
    cards = [...cardsBox.querySelectorAll('.car')];
    cars = cards.map(card => ({
      card,
      year: Number(card.dataset.year),
      mileage: Number(card.dataset.mileage),
      price: Number(card.dataset.price)
    }));
    updateCatalog();
  });
  updateCatalog();
}

const contactForm = document.querySelector('#contact-form');

if (contactForm) {
  contactForm.addEventListener('submit', async event => {
    event.preventDefault();
    const name = document.querySelector('#name').value.trim();
    const email = document.querySelector('#email').value.trim();
    const message = document.querySelector('#message').value.trim();
    const errors = {
      name: name.length < 2 ? 'Напишите имя не короче двух букв.' : '',
      email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? '' : 'Введите почту в формате name@example.ru.',
      message: message.length < 10 ? 'Напишите хотя бы 10 символов.' : ''
    };

    Object.entries(errors).forEach(([field, text]) => {
      document.querySelector(`#${field}-error`).textContent = text;
    });

    const result = document.querySelector('#contact-result');
    if (Object.values(errors).some(Boolean)) { result.textContent = 'Исправьте поля формы.'; return; }
    if (location.protocol === 'file:') { result.textContent = 'Для отправки откройте сайт через сервер.'; return; }
    const carName = new URLSearchParams(location.search).get('car');
    const carId = autoCars.find(car => car.name === carName)?.id || null;
    try {
      const response = await fetch('/api/inquiries', {
        method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({car_id: carId, message: `${name} (${email}): ${message}`})
      });
      if (response.status === 401) { result.innerHTML = 'Для отправки <a href="auth.html">войдите в аккаунт</a>.'; return; }
      result.textContent = response.ok ? 'Сообщение сохранено в личном кабинете.' : 'Не удалось сохранить сообщение. Попробуйте позже.';
      if (response.ok) contactForm.reset();
    } catch { result.textContent = 'Нет связи с сервером. Проверьте подключение и повторите отправку.'; }
  });
}

const exchangeRate = document.querySelector('#exchange-rate');

if (exchangeRate) {
  async function loadRate() {
    try {
      const response = await fetch('https://www.cbr-xml-daily.ru/daily_json.js');
      if (!response.ok) throw new Error('Ошибка ответа сервера');
      const data = await response.json();
      const value = data.Valute.USD.Value / data.Valute.USD.Nominal;
      exchangeRate.textContent = `Курс доллара: ${value.toFixed(2)} ₽ за 1 USD`;
    } catch (error) {
      exchangeRate.textContent = 'Не удалось загрузить курс валют. Каталог работает без него.';
    }
  }
  loadRate();
}


const autoCars = [];

const compareKey = 'avtograf-compare';
let compareMemory=null;
const validCarIds=ids=>[...new Set(ids.map(Number))].filter(id=>Number.isSafeInteger(id)&&id>0).slice(0,4);
function savedCars(){
  if(compareMemory!==null)return compareMemory;
  const fromUrl=new URLSearchParams(location.search).get('compare');
  try{
    const saved=localStorage.getItem(compareKey);
    if(location.protocol!=='file:'&&saved!==null){
      const ids=JSON.parse(saved);
      compareMemory=Array.isArray(ids)?validCarIds(ids):[];
      return compareMemory;
    }
  }catch{}
  if(fromUrl!==null){compareMemory=validCarIds(fromUrl?fromUrl.split(','):[]);return compareMemory}
  try{const saved=JSON.parse(localStorage.getItem(compareKey)||'[]');compareMemory=Array.isArray(saved)?validCarIds(saved):[]}
  catch{compareMemory=[]}
  return compareMemory;
}
function syncCompareLinks(ids){
  document.querySelectorAll('a[href]').forEach(link=>{
    const raw=link.getAttribute('href');
    if(!raw||raw.startsWith('#')||raw.startsWith('mailto:')||raw.startsWith('tel:'))return;
    const url=new URL(raw,location.href);
    if(url.protocol!=='file:'&&url.origin!==location.origin)return;
    if(ids.length)url.searchParams.set('compare',ids.join(','));else url.searchParams.delete('compare');
    link.href=url.href;
  });
}
function saveCars(ids){
  compareMemory=validCarIds(ids);
  try{localStorage.setItem(compareKey,JSON.stringify(compareMemory))}catch{}
  try{const url=new URL(location.href);if(compareMemory.length)url.searchParams.set('compare',compareMemory.join(','));else url.searchParams.delete('compare');history.replaceState(null,'',url.href)}catch{}
  syncCompareLinks(compareMemory);renderCompareButtons();renderComparePage();showCompareNotice(compareMemory.length);
}
function toggleCompare(id){const ids=savedCars();if(ids.includes(id))saveCars(ids.filter(x=>x!==id));else if(ids.length<4)saveCars([...ids,id]);else{const status=document.querySelector('#picker-status');if(status)status.textContent='Можно выбрать не больше 4 автомобилей'}}
function renderCompareButtons(){const ids=savedCars();document.querySelectorAll('.compare-badge').forEach(badge=>{badge.textContent=String(ids.length);badge.hidden=ids.length===0});document.querySelectorAll('.compare-add').forEach(button=>{const active=ids.includes(Number(button.dataset.car));button.classList.toggle('is-selected',active);button.setAttribute('aria-pressed',String(active));button.setAttribute('aria-label',(active?'Убрать ':'Добавить ')+(autoCars.find(car=>car.id===Number(button.dataset.car))?.name||'автомобиль')+' '+(active?'из сравнения':'к сравнению'));button.innerHTML=button.classList.contains('detail-compare')?(active?'✓ В сравнении':'＋ Сравнить'):(active?'<span aria-hidden="true">✓</span>':'<span aria-hidden="true">＋</span>')})}
document.addEventListener('click',event=>{const button=event.target.closest('.compare-add');if(button)toggleCompare(Number(button.dataset.car))});
function createPicker(){const grid=document.querySelector('#compare-picker-grid');if(!grid)return;grid.replaceChildren();for(const car of autoCars){const item=document.createElement('button');item.type='button';item.className='picker-car';item.dataset.car=String(car.id);const img=document.createElement('img');img.src=car.image||'assets/car-'+String(car.id).padStart(2,'0')+'.webp';img.alt='';const info=document.createElement('span');info.className='picker-info';const name=document.createElement('strong');name.textContent=car.name;const details=document.createElement('small');details.textContent=car.year+' · '+car.price.toLocaleString('ru-RU')+' ₽';info.append(name,details);const mark=document.createElement('span');mark.className='picker-mark';mark.setAttribute('aria-hidden','true');item.append(img,info,mark);item.addEventListener('click',()=>toggleCompare(car.id));grid.append(item)}}
function renderComparePage(){
  const grid=document.querySelector('#compare-picker-grid');if(!grid)return;
  const ids=savedCars(),cars=ids.map(id=>autoCars.find(car=>car.id===id)).filter(Boolean);
  document.querySelector('#picker-status').textContent='Выбрано: '+cars.length+' из 4';
  grid.querySelectorAll('.picker-car').forEach(button=>{const active=ids.includes(Number(button.dataset.car));button.classList.toggle('is-selected',active);button.setAttribute('aria-pressed',String(active));button.querySelector('.picker-mark').textContent=active?'✓':'＋'});
  const results=document.querySelector('#compare-results');results.hidden=!cars.length;if(!cars.length)return;
  document.querySelector('#compare-count').textContent=cars.length===1?'Добавьте ещё одну машину для сравнения':'Сравниваются '+cars.length+' автомобиля';
  const sort=document.querySelector('#compare-sort')?.value||'original';
  if(sort==='price')cars.sort((a,b)=>a.price-b.price);
  if(sort==='year')cars.sort((a,b)=>b.year-a.year);
  if(sort==='mileage')cars.sort((a,b)=>a.mileage-b.mileage);
  const table=document.querySelector('#compare-table');
  const cell=(value,tag='td')=>{const element=document.createElement(tag);element.textContent=value;return element};
  const head=document.createElement('tr');head.append(cell('Параметр','th'));
  for(const car of cars){const th=document.createElement('th'),img=document.createElement('img'),link=document.createElement('a'),remove=document.createElement('button');img.src=car.image||'assets/car-'+String(car.id).padStart(2,'0')+'.webp';img.alt='';link.href='car.html?id='+car.id;link.textContent=car.name;remove.type='button';remove.className='table-remove';remove.textContent='Убрать';remove.addEventListener('click',()=>toggleCompare(car.id));th.append(img,link,remove);head.append(th)}table.tHead.replaceChildren(head);
  const fields=[['price','Цена',car=>car.price.toLocaleString('ru-RU')+' ₽','min'],['year','Год',car=>String(car.year),'max'],['mileage','Пробег',car=>car.mileage.toLocaleString('ru-RU')+' км','min'],['body','Кузов',car=>car.body,null]];
  const rows=[];for(const [field,label,format,direction] of fields){if(!document.querySelector('[data-compare-field="'+field+'"]').checked)continue;const row=document.createElement('tr');row.append(cell(label,'th'));const best=direction?(direction==='min'?Math.min:Math.max)(...cars.map(car=>car[field])):null;cars.forEach(car=>{const value=cell(format(car));if(cars.length>1&&best!==null&&car[field]===best)value.classList.add('best-value');row.append(value)});rows.push(row)}table.tBodies[0].replaceChildren(...rows);
  syncCompareLinks(ids);
}
createPicker();syncCompareLinks(savedCars());renderCompareButtons();renderComparePage();const clear=document.querySelector('#clear-compare');if(clear)clear.addEventListener('click',()=>saveCars([]));document.querySelectorAll('[data-compare-field]').forEach(input=>input.addEventListener('change',renderComparePage));const compareSort=document.querySelector('#compare-sort');if(compareSort)compareSort.addEventListener('change',renderComparePage);

function showCompareNotice(count){let notice=document.querySelector('#compare-notice');if(!notice){notice=document.createElement('div');notice.id='compare-notice';notice.className='compare-notice';notice.setAttribute('role','status');document.body.append(notice)}notice.replaceChildren();const message=document.createElement('span');message.textContent=count?('В сравнении: '+count+' из 4'):'Список сравнения пуст';notice.append(message);if(count){const link=document.createElement('a');const url=new URL('compare.html',location.href);url.searchParams.set('compare',savedCars().join(','));link.href=url.href;link.textContent='Открыть сравнение';notice.append(link)}notice.classList.add('is-visible');clearTimeout(showCompareNotice.timer);showCompareNotice.timer=setTimeout(()=>notice.classList.remove('is-visible'),3500)}
const cityToggle=document.querySelector('.header-city'),cityMenu=document.querySelector('#city-menu');
function closeMenus(){if(cityMenu){cityMenu.hidden=true;cityToggle.setAttribute('aria-expanded','false');document.body.classList.remove('city-open')}}
if(cityToggle)cityToggle.addEventListener('click',event=>{event.stopPropagation();const next=cityMenu.hidden;closeMenus();cityMenu.hidden=!next;cityToggle.setAttribute('aria-expanded',String(next));document.body.classList.toggle('city-open',next)});
document.addEventListener('click',event=>{if(!event.target.closest('.city-wrap'))closeMenus()});document.addEventListener('keydown',event=>{if(event.key==='Escape')closeMenus()});
function setCity(city){document.querySelectorAll('.city-name').forEach(node=>node.textContent=city);const intro=document.querySelector('.home-hero>p');if(intro)intro.firstChild.textContent='Город: '+city+' · ';try{localStorage.setItem('avtograf-city',city)}catch{}document.querySelectorAll('.city-option').forEach(button=>button.classList.toggle('is-selected',button.dataset.city===city));closeMenus()}
let initialCity='Санкт-Петербург';try{initialCity=localStorage.getItem('avtograf-city')||initialCity}catch{}if(!["Санкт-Петербург","Москва","Новосибирск","Екатеринбург","Казань","Нижний Новгород","Самара","Челябинск","Ростов-на-Дону","Краснодар"].includes(initialCity))initialCity='Санкт-Петербург';setCity(initialCity);
document.querySelectorAll('.city-option').forEach(button=>button.addEventListener('click',()=>setCity(button.dataset.city)));


const requestedCar=new URLSearchParams(location.search).get('car');if(requestedCar){const messageField=document.querySelector('#message');if(messageField&&!messageField.value)messageField.value='Здравствуйте! Хочу узнать об автомобиле '+requestedCar+'.';}


document.addEventListener('cars:loaded',()=>{createPicker();renderCompareButtons();renderComparePage()});

