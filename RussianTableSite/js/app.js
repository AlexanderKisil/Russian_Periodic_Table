(function () {
  'use strict';

  const SORT_OPTIONS = {
    vrp_per_capita: { label: 'ВРП на душу', format: formatCurrency },
    population: { label: 'Население', format: formatPopulation },
    avg_salary: { label: 'Зарплата, тыс. ₽', format: formatSalary },
    density: { label: 'Плотность', format: formatDensity },
    unemployment_rate: { label: 'Безработица, %', format: (v) => v != null ? v.toFixed(1) + '%' : '—' },
    investment: { label: 'Инвестиции', format: formatInvestment },
  };

  const PANEL_LABELS = {
    population: 'Население, чел.',
    vrp_per_capita: 'ВРП на душу населения, руб.',
    avg_salary: 'Средняя зарплата, тыс. руб.',
    unemployment_rate: 'Уровень безработицы, %',
    urban_share: 'Доля городского населения, %',
    density: 'Плотность населения, чел/км²',
    investment: 'Инвестиции в основной капитал, млн руб.',
  };

  /** Буквенные коды регионов (2–4 латинские буквы) */
  const LETTER_CODES = {
    1: 'AD', 2: 'ALT', 3: 'BA', 4: 'BUR', 5: 'DAG', 6: 'ING', 7: 'KBR', 8: 'KLM', 9: 'KCH', 10: 'KRL',
    11: 'KOM', 12: 'CRM', 13: 'ME', 14: 'MOR', 15: 'SAK', 16: 'NOS', 17: 'TAT', 18: 'TUV', 19: 'UDM', 20: 'KHA',
    21: 'CHE', 22: 'CHU', 23: 'ALTK', 24: 'ZAB', 25: 'KAM', 26: 'KDA', 27: 'KYA', 28: 'PER', 29: 'PRI', 30: 'STA',
    31: 'KHB', 32: 'AMU', 33: 'ARH', 34: 'AST', 35: 'BEL', 36: 'BRY', 37: 'VLA', 38: 'VGG', 39: 'VLG', 40: 'VOR',
    41: 'IVA', 42: 'IRK', 43: 'KLN', 44: 'KLG', 45: 'KEM', 46: 'KIR', 47: 'KOS', 48: 'KUR', 49: 'KRS', 50: 'LEN',
    51: 'LIP', 52: 'MAG', 53: 'MSO', 54: 'MUR', 55: 'NIZ', 56: 'NGR', 57: 'NSK', 58: 'OMS', 59: 'ORE', 60: 'ORL',
    61: 'PEN', 62: 'PSK', 63: 'ROS', 64: 'RYA', 65: 'SAM', 66: 'SAR', 67: 'SAH', 68: 'SVE', 69: 'SMO', 70: 'TAM',
    71: 'TVE', 72: 'TOM', 73: 'TUL', 74: 'TYU', 75: 'ULY', 76: 'CHEL', 77: 'YAR', 78: 'MSK', 79: 'SPB', 80: 'SEV',
    81: 'JAR', 82: 'NEN', 83: 'KHM', 84: 'CHUK', 85: 'YAN',
  };

  /** Кластеры по населению (как группы в таблице Менделеева) */
  const CLUSTERS = [
    { id: 1, label: 'Очень малые', range: '< 200 тыс', min: 0, max: 200000 },
    { id: 2, label: 'Малые', range: '200 тыс – 1 млн', min: 200000, max: 1000000 },
    { id: 3, label: 'Средние', range: '1 млн – 3 млн', min: 1000000, max: 3000000 },
    { id: 4, label: 'Крупные / мегаполисы', range: '> 3 млн', min: 3000000, max: Infinity },
  ];

  let regions = [];
  let sortBy = 'vrp_per_capita';

  let gridEl, sortSelect, panel, panelCard, panelCardName, panelCardLetter, panelCardVrp, panelTitle, panelBody;
  let pinnedRegionCode = null;
  /** Видимость групп по кластерам: 1–4 = true (вкл) / false (выкл). По умолчанию все вкл. */
  let visibleClusters = { 1: true, 2: true, 3: true, 4: true };

  function updateClusterVisibility() {
    if (!gridEl) return;
    [1, 2, 3, 4].forEach(function (id) {
      var section = gridEl.querySelector('.region-grid__group--cluster-' + id);
      if (section) section.style.display = visibleClusters[id] ? '' : 'none';
      var btn = document.querySelector('.cluster-legend__item[data-cluster="' + id + '"]');
      if (btn) {
        btn.setAttribute('aria-pressed', visibleClusters[id]);
        btn.classList.toggle('cluster-legend__item--off', !visibleClusters[id]);
      }
    });
  }

  function setupLegendButtons() {
    document.querySelectorAll('.cluster-legend__item[data-cluster]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = parseInt(btn.getAttribute('data-cluster'), 10);
        visibleClusters[id] = !visibleClusters[id];
        updateClusterVisibility();
      });
    });
  }

  function init() {
    gridEl = document.getElementById('regionGrid');
    sortSelect = document.getElementById('sortBy');
    panel = document.getElementById('panel');
    panelCard = document.getElementById('panelCard');
    panelCardName = document.getElementById('panelCardName');
    panelCardLetter = document.getElementById('panelCardLetter');
    panelCardVrp = document.getElementById('panelCardVrp');
    panelTitle = document.getElementById('panelTitle');
    panelBody = document.getElementById('panelBody');
    if (!gridEl || !panel) return;
    setupLegendButtons();
    sortSelect.addEventListener('change', function () {
      sortBy = sortSelect.value;
      renderGrid();
    });
    fetch('js/data.json')
      .then(function (r) {
        if (!r.ok) throw new Error('Не удалось загрузить данные');
        return r.json();
      })
      .then(function (data) {
        regions = Array.isArray(data) ? data : [];
        renderGrid();
      })
      .catch(function (err) {
        if (gridEl) gridEl.innerHTML = '<p class="region-grid__empty" style="padding: 2rem; color: #c00;">Ошибка загрузки данных: ' + escapeHtml(err.message) + '. Запустите сайт через локальный сервер (например npx serve .).</p>';
      });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  function formatNumber(num) {
    if (num == null || isNaN(num)) return '—';
    return num.toLocaleString('ru-RU');
  }

  function formatCurrency(num) {
    if (num == null || isNaN(num)) return '—';
    if (num >= 1e6) return (num / 1e6).toFixed(1).replace('.', ',') + ' млн ₽';
    if (num >= 1e3) return (num / 1e3).toFixed(0) + ' тыс. ₽';
    return num.toLocaleString('ru-RU') + ' ₽';
  }

  function formatPopulation(num) {
    if (num == null || isNaN(num)) return '—';
    if (num >= 1e6) return (num / 1e6).toFixed(1).replace('.', ',') + ' млн';
    if (num >= 1e3) return (num / 1e3).toFixed(0) + ' тыс.';
    return formatNumber(num);
  }

  function formatSalary(num) {
    if (num == null || isNaN(num)) return '—';
    return num.toFixed(1).replace('.', ',') + ' тыс. ₽';
  }

  function formatDensity(num) {
    if (num == null || isNaN(num)) return '—';
    return num.toLocaleString('ru-RU') + ' чел/км²';
  }

  function formatInvestment(num) {
    if (num == null || isNaN(num)) return '—';
    if (num >= 1e6) return (num / 1e6).toFixed(1).replace('.', ',') + ' трлн';
    if (num >= 1e3) return (num / 1e3).toFixed(1).replace('.', ',') + ' млрд';
    return formatNumber(num) + ' млн';
  }

  /** Кластер по населению: 1 = очень малые, 2 = малые, 3 = средние, 4 = крупные */
  function getCluster(population) {
    if (population == null || isNaN(population)) return 1;
    const pop = Number(population);
    for (let i = CLUSTERS.length - 1; i >= 0; i--) {
      if (pop >= CLUSTERS[i].min && pop < CLUSTERS[i].max) return CLUSTERS[i].id;
    }
    return 4;
  }

  function getClusterInfo(clusterId) {
    return CLUSTERS.find(function (c) { return c.id === clusterId; }) || CLUSTERS[0];
  }

  function getSortedRegions() {
    const key = sortBy;
    return [...regions].sort(function (a, b) {
      const ca = getCluster(a.population);
      const cb = getCluster(b.population);
      if (ca !== cb) return ca - cb;
      const va = a[key];
      const vb = b[key];
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      return (vb - va);
    });
  }

  function getLetterCode(regionCode) {
    return LETTER_CODES[regionCode] || String(regionCode);
  }

  function formatVrpShort(num) {
    if (num == null || isNaN(num)) return '—';
    if (num >= 1e6) return (num / 1e6).toFixed(1).replace('.', ',') + ' млн ₽';
    if (num >= 1e3) return (num / 1e3).toFixed(0) + ' тыс. ₽';
    return num.toLocaleString('ru-RU') + ' ₽';
  }

  function getRegionByCode(code) {
    return regions.find(function (r) { return r.region_code === code; }) || null;
  }

  function updatePanel(region) {
    if (!region) {
      panel.setAttribute('data-empty', 'true');
      return;
    }
    panel.setAttribute('data-empty', 'false');
    const clusterId = getCluster(region.population);
    panelCard.className = 'panel__card panel__card--cluster-' + clusterId;
    panelCard.setAttribute('aria-hidden', 'false');
    panelCardName.textContent = region.region_name;
    panelCardLetter.textContent = getLetterCode(region.region_code);
    panelCardVrp.textContent = formatVrpShort(region.vrp_per_capita);
    panelTitle.textContent = region.region_name;

    const rows = ['population', 'vrp_per_capita', 'avg_salary', 'unemployment_rate', 'urban_share', 'density', 'investment'];
    let tableHtml = '<table class="panel__table"><tbody>';
    rows.forEach(function (key) {
      const label = PANEL_LABELS[key];
      let val = region[key];
      if (key === 'population') val = formatNumber(Math.round(val));
      else if (key === 'vrp_per_capita') val = formatNumber(Math.round(val));
      else if (key === 'avg_salary') val = val != null ? val.toFixed(2).replace('.', ',') : '—';
      else if (key === 'unemployment_rate' || key === 'urban_share') val = val != null ? val.toFixed(1).replace('.', ',') + '%' : '—';
      else if (key === 'density') val = val != null ? val.toLocaleString('ru-RU') : '—';
      else if (key === 'investment') val = formatNumber(Math.round(val));
      else val = val != null ? val : '—';
      tableHtml += '<tr><th>' + escapeHtml(label) + '</th><td>' + escapeHtml(String(val)) + '</td></tr>';
    });
    tableHtml += '</tbody></table>';
    panelBody.innerHTML = tableHtml;
  }

  function updatePinnedClass() {
    gridEl.querySelectorAll('.region-card').forEach(function (el) {
      el.classList.toggle('region-card--pinned', Number(el.dataset.regionCode) === pinnedRegionCode);
    });
  }

  function renderCard(region) {
    const clusterId = getCluster(region.population);
    const clusterInfo = getClusterInfo(clusterId);
    const letterCode = getLetterCode(region.region_code);
    const vrpFormatted = formatVrpShort(region.vrp_per_capita);

    const card = document.createElement('article');
    card.className = 'region-card region-card--cluster-' + clusterId;
    if (region.region_code === pinnedRegionCode) card.classList.add('region-card--pinned');
    card.setAttribute('role', 'button');
    card.tabIndex = 0;
    card.dataset.regionCode = region.region_code;
    card.title = clusterInfo.label + ': ' + clusterInfo.range;
    card.innerHTML =
      '<div class="region-card__body">' +
      '<div class="region-card__name">' + escapeHtml(region.region_name) + '</div>' +
      '<div class="region-card__letter">' + escapeHtml(letterCode) + '</div>' +
      '<div class="region-card__vrp">' + escapeHtml(vrpFormatted) + '</div>' +
      '</div>';

    card.addEventListener('mouseenter', function () {
      updatePanel(region);
    });
    card.addEventListener('mouseleave', function () {
      updatePanel(pinnedRegionCode != null ? getRegionByCode(pinnedRegionCode) : null);
    });
    card.addEventListener('click', function (e) {
      e.preventDefault();
      if (pinnedRegionCode === region.region_code) {
        pinnedRegionCode = null;
        updatePanel(null);
      } else {
        pinnedRegionCode = region.region_code;
        updatePanel(region);
      }
      updatePinnedClass();
    });
    card.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (pinnedRegionCode === region.region_code) {
          pinnedRegionCode = null;
          updatePanel(null);
        } else {
          pinnedRegionCode = region.region_code;
          updatePanel(region);
        }
        updatePinnedClass();
      }
    });

    return card;
  }

  function escapeHtml(s) {
    const div = document.createElement('div');
    div.textContent = s;
    return div.innerHTML;
  }

  /** Группировка по кластерам для блочного расположения (как в таблице Менделеева) */
  function getRegionsByCluster() {
    const sorted = getSortedRegions();
    const byCluster = { 1: [], 2: [], 3: [], 4: [] };
    sorted.forEach(function (region) {
      const c = getCluster(region.population);
      if (byCluster[c]) byCluster[c].push(region);
    });
    return byCluster;
  }

  function renderGrid() {
    if (!gridEl) return;
    gridEl.innerHTML = '';
    if (!regions || regions.length === 0) {
      gridEl.innerHTML = '<p class="region-grid__empty">Нет данных для отображения. Проверьте загрузку js/data.json.</p>';
      if (panel) panel.setAttribute('data-empty', 'true');
      return;
    }
    const byCluster = getRegionsByCluster();
    /* Порядок групп: от крупных к малым (4 → 1) */
    CLUSTERS.slice().reverse().forEach(function (cluster) {
      const list = byCluster[cluster.id];
      if (!list || list.length === 0) return;
      const section = document.createElement('section');
      section.className = 'region-grid__group region-grid__group--cluster-' + cluster.id;
      section.setAttribute('aria-labelledby', 'region-grid__title-' + cluster.id);
      section.innerHTML =
        '<h2 id="region-grid__title-' + cluster.id + '" class="region-grid__title">' +
        escapeHtml(cluster.label) + ' <span class="region-grid__range">(' + escapeHtml(cluster.range) + ')</span>' +
        '</h2>' +
        '<div class="region-grid__cluster"></div>';
      const clusterEl = section.querySelector('.region-grid__cluster');
      list.forEach(function (region) {
        clusterEl.appendChild(renderCard(region));
      });
      gridEl.appendChild(section);
    });
    updatePinnedClass();
    updateClusterVisibility();
    if (pinnedRegionCode != null) {
      updatePanel(getRegionByCode(pinnedRegionCode));
    } else {
      if (panel) panel.setAttribute('data-empty', 'true');
    }
  }

})();
