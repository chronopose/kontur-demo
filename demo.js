'use strict';

const $ = selector => document.querySelector(selector);
const roles = $('#role');
const filters = $('#filters');
const form = $('#edit');
const dialog = $('#editor');
const storageKey = 'kontur-pages-v1';
let initial = [];
let rows = [];
let editing = null;

function text(tag, value) {
  const node = document.createElement(tag);
  node.textContent = value;
  return node;
}

function populate(select, values, placeholder) {
  const previous = select.value;
  select.replaceChildren();
  if (placeholder) select.add(new Option(placeholder, ''));
  for (const value of [...new Set(values)].sort((a,b) => a.localeCompare(b,'ru'))) {
    select.add(new Option(value, value));
  }
  if ([...select.options].some(option => option.value === previous)) select.value = previous;
}

function save(message) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(rows));
  } catch {
    message += ' Хранилище браузера недоступно. Изменения действуют до перезагрузки.';
  }
  $('#feedback').textContent = message;
  render();
}

function openEditor(row) {
  editing = row?.item_id ?? null;
  form.reset();
  $('#form-error').textContent = '';
  $('#editor-title').textContent = row ? 'Редактирование товара' : 'Новый товар';
  if (row) for (const input of form.elements) if (input.name) input.value = row[input.name] ?? '';
  dialog.showModal();
  form.elements.item_name.focus();
}

function card(row) {
  const node = document.createElement('article');
  const facts = document.createElement('dl');
  for (const [label, value] of [
    ['Бренд и модель', row.brand_name+' '+row.model_name],
    ['Категория', row.category_name],
    ['Поставщик', row.supplier_name],
    ['Склад', row.warehouse_name],
    ['Гарантия', row.warranty_months+' мес.']
  ]) {
    const group = document.createElement('div');
    group.append(text('dt',label), text('dd',value));
    facts.append(group);
  }
  const actions = document.createElement('div');
  actions.className = 'bar';
  const edit = text('button','Изменить');
  edit.onclick = () => openEditor(row);
  actions.append(edit);
  if (roles.value === 'admin') {
    const remove = text('button','Удалить');
    remove.onclick = () => {
      if (roles.value === 'admin' && window.confirm('Удалить карточку «'+row.item_name+'»?')) {
        rows = rows.filter(item => item.item_id !== row.item_id);
        save('Карточка удалена.');
      }
    };
    actions.append(remove);
  }
  node.append(text('small',row.sku), text('h3',row.item_name), facts, actions);
  return node;
}

function render() {
  const fields = filters.elements;
  populate(fields.category, rows.map(row => row.category_name), 'Все категории');
  populate(fields.warehouse, initial.map(row => row.warehouse_name), 'Все склады');
  const q = fields.q.value.trim().toLocaleLowerCase('ru');
  const sku = q.replace(/\s+/gu,'').replace(/[‐‑‒–—−]/g,'-').toUpperCase();
  const visible = rows.filter(row =>
    (!fields.category.value || row.category_name === fields.category.value) &&
    (!fields.warehouse.value || row.warehouse_name === fields.warehouse.value) &&
    (row.sku.includes(sku) || [row.item_name,row.brand_name,row.model_name,row.item_description,
      row.category_name,row.supplier_name,row.warehouse_name].join(' ').toLocaleLowerCase('ru').includes(q)));
  if (fields.sort.value === 'name') visible.sort((a,b) => a.item_name.localeCompare(b.item_name,'ru'));
  if (fields.sort.value === 'warranty') visible.sort((a,b) => b.warranty_months-a.warranty_months || a.item_name.localeCompare(b.item_name,'ru'));
  $('#count').textContent = visible.length+' из '+rows.length;
  $('#total-items').textContent = rows.length;
  $('#total-categories').textContent = new Set(rows.map(row => row.category_name)).size;
  $('#total-suppliers').textContent = new Set(rows.map(row => row.supplier_name)).size;
  $('#cards').replaceChildren(...visible.map(card));
  $('#empty').hidden = visible.length > 0;
  const counts = new Map();
  for (const row of rows) {
    const group = counts.get(row.category_name) ?? {n:0, months:0};
    group.n++;
    group.months += row.warranty_months;
    counts.set(row.category_name,group);
  }
  const max = Math.max(1,...[...counts.values()].map(group => group.n));
  const stats = [...counts].sort((a,b) => b[1].n-a[1].n || a[0].localeCompare(b[0],'ru')).map(([name,group]) => {
    const line = document.createElement('div');
    line.className = 'stat';
    const bar = document.createElement('progress');
    bar.setAttribute('aria-label', name+' — карточки');
    bar.max=max;
    bar.value=group.n;
    line.append(text('span',name),bar,text('span',group.n+' шт. · '+Math.round(group.months/group.n)+' мес.'));
    return line;
  });
  $('#stats').replaceChildren(...stats);
  renderWarehouses();
}

function renderWarehouses() {
  const counts = new Map(initial.map(item => [item.warehouse_name, 0]));
  for (const row of rows) counts.set(row.warehouse_name, (counts.get(row.warehouse_name) || 0) + 1);
  const maximum = Math.max(1, ...counts.values());
  const bars = [...counts].sort(([a],[b]) => a.localeCompare(b,'ru')).map(([name,count]) => {
    const button = document.createElement('button');
    const bar = document.createElement('progress');
    bar.max = maximum;
    bar.value = count;
    bar.setAttribute('aria-hidden','true');
    button.append(text('span',name),bar,text('strong',count));
    button.setAttribute('aria-label','Показать товары склада «'+name+'», карточек '+count);
    button.onclick = () => {
      filters.reset();
      filters.elements.warehouse.value = name;
      $('[data-tab=catalog]').click();
      render();
      filters.elements.warehouse.focus();
    };
    return button;
  });
  $('#warehouse-bars').replaceChildren(...bars);
}

async function setup() {
  const response = await fetch('demo-data.json');
  if (!response.ok) throw new Error('Данные недоступны');
  initial = await response.json();
  try {
    rows = JSON.parse(localStorage.getItem(storageKey)) ?? initial.slice();
    if (!Array.isArray(rows)) rows = initial.slice();
  } catch {
    rows = initial.slice();
  }
  for (const field of ['supplier_name','warehouse_name']) {
    populate(form.elements[field], initial.map(row => row[field]));
  }
  $('#add').onclick = () => openEditor(null);
  $('#reset').onclick = () => {
    if (window.confirm('Восстановить исходные карточки в этом браузере?')) {
      rows = initial.slice();
      filters.reset();
      save('Учебные данные восстановлены.');
    }
  };
  $('#cancel').onclick = () => dialog.close();
  $('#clear').onclick = () => {
    filters.reset();
    render();
    filters.elements.q.focus();
  };
  roles.onchange = render;
  filters.oninput = render;
  filters.onsubmit = event => event.preventDefault();
  form.onsubmit = event => {
    event.preventDefault();
    const row = Object.fromEntries([...new FormData(form)].map(([key,value]) => [key,value.trim()]));
    for (const input of form.querySelectorAll('[required]')) {
      if (!row[input.name]) {
        $('#form-error').textContent = 'Заполните все обязательные поля.';
        input.focus();
        return;
      }
    }
    row.sku = row.sku.replace(/\s+/g,'').replace(/[‐‑‒–—−]/g,'-').toUpperCase();
    if (!/^[A-ZА-ЯЁ0-9][A-ZА-ЯЁ0-9._/-]{0,29}$/u.test(row.sku) ||
        rows.some(item => item.sku === row.sku && item.item_id !== editing)) {
      $('#form-error').textContent = 'Укажите уникальный артикул. Начните его с буквы или цифры.';
      form.elements.sku.focus();
      return;
    }
    row.warranty_months = Number(row.warranty_months);
    row.item_id = editing ?? Math.max(0,...rows.map(item => item.item_id))+1;
    rows = editing === null ? [row,...rows] : rows.map(item => item.item_id === editing ? row : item);
    dialog.close();
    save('Карточка сохранена.');
  };
  render();
}

for (const tab of document.querySelectorAll('[data-tab]')) {
  tab.onclick = () => {
    for (const button of document.querySelectorAll('[data-tab]')) {
      button.setAttribute('aria-pressed',String(button===tab));
      document.getElementById(button.dataset.tab).hidden = button!==tab;
    }
  };
}
setup().catch(() => { $('#feedback').textContent = 'Учебные данные не загрузились. Обновите страницу.'; });
