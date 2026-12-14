export const STEPS = [
  { title: 'جستجوی نیاز', text: 'نام کالا یا دستهٔ مورد نیازتان را جستجو کنید؛ فهرست فروشندگان و قیمت‌های به‌روز همان لحظه پیش رویتان می‌آید.' },
  { title: 'مشاهدهٔ کالاها', text: 'مشخصات فنی، ابعاد، استاندارد و تصاویر هر کالا را ببینید تا دقیقاً همان چیزی را انتخاب کنید که پروژه‌تان می‌خواهد.' },
  { title: 'بررسی فروشندگان', text: 'سابقهٔ فروشنده، امتیاز خریداران قبلی و شرایط تحویل را بررسی کنید و با اطمینان بیشتری تصمیم بگیرید.' },
  { title: 'مقایسهٔ قیمت', text: 'قیمت پیشنهادی فروشندگان مختلف را کنار هم بگذارید؛ تفاوت‌ها شفاف است و انتخاب نهایی با شماست.' },
  { title: 'انتخاب', text: 'کالا و فروشندهٔ دلخواهتان را انتخاب کنید؛ جزئیات سفارش پیش از نهایی‌شدن کاملاً قابل بازبینی است.' },
  { title: 'ثبت سفارش', text: 'سفارش را ثبت کنید؛ هر قدم در پنل شما ثبت می‌شود و وضعیت آن را هر لحظه می‌بینید.' },
  { title: 'پرداخت یا هماهنگی', text: 'پرداخت آنلاین یا هماهنگی مستقیم با فروشنده؛ هر کدام که برای شما راحت‌تر و مطمئن‌تر است.' },
  { title: 'ارسال و تحویل', text: 'زمان و محل تحویل را هماهنگ کنید و مرسوله را در مقصد، با بارنامهٔ مشخص تحویل بگیرید.' },
  { title: 'ثبت نظر', text: 'تجربهٔ خریدتان را ثبت کنید تا خریداران بعدی با اطلاعات بیشتری انتخاب کنند.' }
];

const fa = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]) ;

let current = null;

function mount(root) {
  const stage = root.querySelector('.ml-journey-stage');
  const panel = root.querySelector('.ml-journey-panel');
  const panelNum = root.querySelector('.ml-panel-num');
  const panelTitle = root.querySelector('.ml-panel-title');
  const panelCount = root.querySelector('.ml-panel-count');
  const panelTyped = root.querySelector('.ml-panel-text span:first-child');
  const progressBar = root.querySelector('.ml-panel-progress');
  const steps = [...root.querySelectorAll('.ml-step')];

  const dots = STEPS.map(() => {
    const dot = document.createElement('i');
    progressBar.appendChild(dot);
    return dot;
  });

  let activeIndex = -1;
  let pinned = false;
  let typeTimer = null;
  let startTimer = null;
  let autoTimer = null;

  const setExpanded = (index, value) => steps[index].querySelector('.ml-step-btn').setAttribute('aria-expanded', String(Boolean(value)));

  function renderProgress(index) {
    dots.forEach((dot, i) => dot.classList.toggle('is-done', i <= index));
  }

  function place(index) {
    const stepRect = steps[index].getBoundingClientRect();
    const stageRect = stage.getBoundingClientRect();
    const center = stepRect.left + stepRect.width / 2 - stageRect.left;
    const width = Math.min(460, stageRect.width - 16);
    const left = Math.max(8, Math.min(center - width / 2, stageRect.width - width - 8));
    const notch = Math.max(26, Math.min(center - left, width - 26));
    panel.style.setProperty('--open-w', width + 'px');
    panel.style.left = left + 'px';
    panel.style.setProperty('--notch-x', notch + 'px');
  }

  function typeText(text) {
    clearInterval(typeTimer);
    clearTimeout(startTimer);
    panelTyped.textContent = '';
    panel.classList.add('is-typing');
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      panelTyped.textContent = text;
      panel.classList.remove('is-typing');
      return;
    }
    let i = 0;
    startTimer = setTimeout(() => {
      typeTimer = setInterval(() => {
        i += 1;
        panelTyped.textContent = text.slice(0, i);
        if (i >= text.length) {
          clearInterval(typeTimer);
          typeTimer = null;
          panel.classList.remove('is-typing');
        }
      }, 24);
    }, 160);
  }

  function open(index, pin) {
    if (activeIndex === index) {
      if (pin) pinned = true;
      return;
    }
    const wasClosed = activeIndex === -1;
    activeIndex = index;
    steps.forEach((step, i) => {
      step.classList.toggle('is-active', i === index);
      setExpanded(i, i === index);
    });
    const data = STEPS[index];
    panelNum.textContent = fa(index + 1);
    panelTitle.textContent = data.title;
    panelCount.textContent = `گام ${fa(index + 1)} از ${fa(STEPS.length)}`;
    renderProgress(index);
    place(index);
    if (wasClosed) {
      panel.classList.add('is-open');
      panel.setAttribute('aria-hidden', 'false');
    }
    typeText(data.text);
    if (pin) pinned = true;
  }

  function close(force) {
    if (!force && pinned) return;
    activeIndex = -1;
    pinned = false;
    clearInterval(typeTimer);
    clearTimeout(startTimer);
    typeTimer = null;
    panel.classList.remove('is-open');
    panel.setAttribute('aria-hidden', 'true');
    panelTyped.textContent = '';
    steps.forEach((step, i) => {
      step.classList.remove('is-active');
      setExpanded(i, false);
    });
  }

  const cleanups = [];

  steps.forEach((step, index) => {
    const btn = step.querySelector('.ml-step-btn');
    const onEnter = event => { if (event.pointerType === 'mouse') open(index); };
    const onFocus = () => open(index);
    const onClick = () => {
      if (activeIndex === index && pinned) close(true);
      else open(index, true);
    };
    btn.addEventListener('pointerenter', onEnter);
    btn.addEventListener('focus', onFocus);
    btn.addEventListener('click', onClick);
    cleanups.push(() => {
      btn.removeEventListener('pointerenter', onEnter);
      btn.removeEventListener('focus', onFocus);
      btn.removeEventListener('click', onClick);
    });
  });

  const onLeave = event => { if (event.pointerType === 'mouse' && !pinned) close(true); };
  root.addEventListener('pointerleave', onLeave);
  cleanups.push(() => root.removeEventListener('pointerleave', onLeave));

  const onDocClick = event => {
    if (pinned && !root.contains(event.target)) {
      pinned = false;
      close(true);
    }
  };
  const onKey = event => { if (event.key === 'Escape') { pinned = false; close(true); } };
  const onResize = () => { if (activeIndex >= 0) place(activeIndex); };
  document.addEventListener('click', onDocClick);
  document.addEventListener('keydown', onKey);
  addEventListener('resize', onResize);

  autoTimer = setTimeout(() => { if (activeIndex === -1) open(3); }, 420);

  return {
    destroy() {
      clearTimeout(autoTimer);
      clearInterval(typeTimer);
      clearTimeout(startTimer);
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onKey);
      removeEventListener('resize', onResize);
      cleanups.forEach(fn => fn());
    }
  };
}

export function syncHomeJourney(on) {
  if (!on) {
    current?.destroy();
    current = null;
    return;
  }
  const root = document.getElementById('homeJourney');
  if (!root) return;
  if (current?.root === root) return;
  current?.destroy();
  current = { root, ...mount(root) };
}
