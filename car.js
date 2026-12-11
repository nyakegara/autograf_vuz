const detail = document.querySelector('#car-detail');
const carId = Number(new URLSearchParams(location.search).get('id'));
const money = value => value.toLocaleString('ru-RU') + ' ₽';

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function renderCar(car, cars) {
  document.title = car.name + ' — Автограф';
  const crumbs = element('div', 'breadcrumbs');
  const back = element('a', '', 'Каталог');
  back.href = 'catalog.html';
  crumbs.append(back, document.createTextNode(' / ' + car.name));
  const title = element('div', 'detail-title');
  title.append(element('h1', '', car.name), element('p', '', car.year + ' · ' + car.mileage.toLocaleString('ru-RU') + ' км · ' + car.body));
  const hero = element('div', 'detail-hero');
  const figure = element('figure', 'detail-photo');
  const photo = element('img');
  photo.src = car.image;
  photo.alt = car.name;
  figure.append(photo);
  const summary = element('aside', 'detail-summary');
  const actions = element('div', 'detail-actions');
  const compare = element('button', 'compare-add detail-compare', '＋ Сравнить');
  compare.type = 'button';
  compare.dataset.car = String(car.id);
  const contact = element('a', 'detail-contact-button', 'Задать вопрос об автомобиле');
  contact.href = 'contacts.html?car=' + encodeURIComponent(car.name);
  actions.append(compare, contact);
  const list = element('dl');
  for (const [label, value] of [['Год выпуска', car.year], ['Пробег', car.mileage.toLocaleString('ru-RU') + ' км'], ['Кузов', car.body]]) {
    const row = element('div', 'spec-row');
    row.append(element('dt', '', label), element('dd', '', value));
    list.append(row);
  }
  summary.append(element('strong', 'detail-price', money(car.price)), actions, element('h2', '', 'Характеристики'), list);
  hero.append(figure, summary);
  const description = element('section', 'detail-description');
  description.append(element('h2', '', 'Об автомобиле'), element('p', '', car.description));
  const related = element('section', 'detail-related');
  related.append(element('h2', '', 'Похожие автомобили'));
  const others = cars.filter(other => other.id !== car.id).sort((a, b) => Number(b.body === car.body) - Number(a.body === car.body)).slice(0, 3);
  for (const other of others) {
    const link = element('a', 'related-car');
    link.href = 'car.html?id=' + other.id;
    const image = element('img');
    image.src = other.image;
    image.alt = other.name;
    image.loading = 'lazy';
    link.append(image, element('span', 'related-name', other.name), element('span', 'related-meta', other.year + ' · ' + other.mileage.toLocaleString('ru-RU') + ' км'), element('strong', '', money(other.price)));
    related.append(link);
  }
  detail.replaceChildren(crumbs, title, hero, description, related);
  renderCompareButtons();
}

async function loadCar() {
  try {
    if (!Number.isInteger(carId) || carId < 1) throw new Error('Автомобиль не найден');
    const response = await fetch('/api/cars/' + carId);
    if (response.status === 404) throw new Error('Автомобиль не найден');
    if (!response.ok) throw new Error('Не удалось загрузить автомобиль');
    const car = await response.json();
    const catalog = await fetch('/api/cars');
    const cars = catalog.ok ? await catalog.json() : [car];
    renderCar(car, cars);
  } catch (error) {
    const title = element('h1', '', error.message);
    const back = element('a', 'soft-button', 'Вернуться в каталог');
    back.href = 'catalog.html';
    detail.replaceChildren(title, back);
  }
}
loadCar();
