async function loadServerCars() {
  if (location.protocol === 'file:') return;
  try {
    const response = await fetch('/api/cars');
    if (!response.ok) throw new Error('Каталог недоступен');
    const cars = await response.json();
    autoCars.splice(0, autoCars.length, ...cars);
    const card = car => {
      const article = document.createElement('article');
      article.className = 'car';
      article.dataset.year = car.year;
      article.dataset.mileage = car.mileage;
      article.dataset.price = car.price;
      const link = document.createElement('a');
      link.className = 'card-hit';
      link.href = `car.html?id=${car.id}`;
      link.setAttribute('aria-label', `Открыть ${car.name}`);
      const button = document.createElement('button');
      button.className = 'compare-add';
      button.type = 'button';
      button.dataset.car = car.id;
      button.setAttribute('aria-label', `Добавить ${car.name} к сравнению`);
      button.textContent = '＋';
      const image = document.createElement('img');
      image.src = car.image;
      image.alt = car.name;
      const title = document.createElement('h3');
      title.textContent = car.name;
      const meta = document.createElement('p');
      meta.className = 'car-meta';
      meta.textContent = `${car.year} · ${car.mileage.toLocaleString('ru-RU')} км`;
      const price = document.createElement('p');
      price.className = 'price';
      price.textContent = `${car.price.toLocaleString('ru-RU')} ₽`;
      article.append(link, button, image, title, meta, price);
      return article;
    };
    const catalog = document.querySelector('#catalog-cars');
    if (catalog) { catalog.replaceChildren(...cars.map(card)); document.dispatchEvent(new Event('cars:updated')); }
    const home = document.querySelector('.home-listings .cars');
    if (home) home.replaceChildren(...cars.slice(0, 6).map(card));
    document.querySelectorAll('.offer-count').forEach(node => node.textContent = `${cars.length} предложений`);
    document.dispatchEvent(new Event('cars:loaded'));
  } catch (error) {
    const status = document.querySelector('#result-count');
    if (status) status.textContent = 'Сервер каталога недоступен. Показаны сохранённые объявления.';
  }
}
loadServerCars();

