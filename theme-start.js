// Runs before the stylesheets so a reload uses the last confirmed appearance.
(() => {
  const root = document.documentElement;
  try {
    const saved = JSON.parse(localStorage.getItem('trivia:appearance:' + location.pathname) || 'null');
    const language=localStorage.getItem('trivia:language')||saved?.lang;
    document.title=language==='ar'?(saved?.siteNameAr||'يو أي إي جيمر'):(saved?.siteName||'UAEGamer');
    if (!saved || !['basic','uae','classic','quiz-color','quiz-mono'].includes(saved.design)) return;
    const emoji=saved.design.startsWith('quiz-');
    root.dataset.design = emoji?'basic':saved.design;
    root.dataset.emoji = emoji?saved.design:'';
    root.dataset.theme = saved.theme === 'light' ? 'light' : 'dark';
    root.dataset.flag = String(!emoji && saved.basicFlag === true);
    if (/^#[0-9a-f]{6}$/i.test(saved.primaryColor) && saved.design !== 'uae')
      root.style.setProperty('--primary', saved.primaryColor);
    window.triviaSavedAppearance = {
      design:saved.design,theme:root.dataset.theme,basicFlag:saved.basicFlag===true,
      fontScale:Math.max(70,Math.min(150,Number(saved.fontScale)||100)),primaryColor:root.style.getPropertyValue('--primary')
    };
  } catch { /* The neutral shell stays visible until the site settings arrive. */ }
})();
