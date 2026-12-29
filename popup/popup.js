/**
 * WAllie - REsponsive: Popup Controller
 */

document.addEventListener('DOMContentLoaded', () => {
  const modeAuto = document.getElementById('mode-auto');
  const modePortrait = document.getElementById('mode-portrait');
  const modeDisabled = document.getElementById('mode-disabled');
  const modeDesc = document.getElementById('mode-desc');
  const disableAnimations = document.getElementById('toggle-disable-animations');
  const toggleListLocked = document.getElementById('toggle-list-locked');
  const resetListWidthBtn = document.getElementById('reset-list-width-btn');
  const listWidthStatus = document.getElementById('list-width-status');
  const inputListMinWidth = document.getElementById('input-list-min-width');
  const inputListMaxWidth = document.getElementById('input-list-max-width');
  const toggleBottomNavBar = document.getElementById('toggle-bottom-nav-bar');
  const toggleHideMetaAi = document.getElementById('toggle-hide-meta-ai');
  const wallpaperPreview = document.getElementById('wallpaper-preview');
  const fileInput = document.getElementById('wallpaper-file-input');
  const clearWallpaperBtn = document.getElementById('clear-wallpaper-btn');

  const t = (key, fallback) =>
    window.extI18n?.t ? window.extI18n.t(key, undefined, fallback) : fallback;

  const DESCRIPTIONS = {
    auto: t('modeDescAuto', 'Auto collapses to single column when window width \u2264 900px.'),
    portrait: t('modeDescPortrait', 'Always uses single-pane mobile layout regardless of window width.'),
    disabled: t('modeDescDisabled', 'Always uses dual-pane desktop layout (disabled portrait view).')
  };

  function updateLayoutModeUI(mode) {
    if (mode === 'portrait' && modePortrait) modePortrait.checked = true;
    else if (mode === 'disabled' && modeDisabled) modeDisabled.checked = true;
    else if (modeAuto) modeAuto.checked = true;

    if (modeDesc) modeDesc.textContent = DESCRIPTIONS[mode] || DESCRIPTIONS.auto;
  }

  function updateWallpaperUI(dataUrl) {
    if (!wallpaperPreview) return;
    if (dataUrl) {
      wallpaperPreview.style.backgroundImage = `url("${dataUrl}")`;
      wallpaperPreview.innerHTML = `<span class="custom-badge">${t('wallpaperCustom', 'Custom')}</span>`;
      if (clearWallpaperBtn) clearWallpaperBtn.style.display = 'inline-flex';
    } else {
      wallpaperPreview.style.backgroundImage = '';
      wallpaperPreview.innerHTML = `<span id="no-wallpaper-label">${t('wallpaperDefault', 'Default Pattern')}</span>`;
      if (clearWallpaperBtn) clearWallpaperBtn.style.display = 'none';
    }
  }

  function updateListWidthStatusUI(customWidth) {
    const hasCustom = typeof customWidth === 'number' && customWidth > 0;
    if (listWidthStatus) {
      listWidthStatus.textContent = hasCustom ? `${Math.round(customWidth)}px` : t('defaultWidthStatus', 'Default (30%)');
    }
    if (resetListWidthBtn) {
      resetListWidthBtn.disabled = !hasCustom;
    }
  }

  chrome.storage?.local?.get?.(
    [
      'layoutMode',
      'disableAnimations',
      'customWallpaper',
      'listCustomWidth',
      'listMinWidth',
      'listMaxWidth',
      'listWidthLocked',
      'bottomNavBar',
      'hideMetaAiButton'
    ],
    (items) => {
      if (items) {
        updateLayoutModeUI(items.layoutMode || 'auto');
        if (disableAnimations) {
          disableAnimations.checked = !!items.disableAnimations;
        }
        if (toggleBottomNavBar) {
          toggleBottomNavBar.checked = !!items.bottomNavBar;
        }
        if (toggleHideMetaAi) {
          toggleHideMetaAi.checked = !!items.hideMetaAiButton;
        }
        if (toggleListLocked) {
          toggleListLocked.checked = !!items.listWidthLocked;
        }
        if (inputListMinWidth) {
          inputListMinWidth.value = String(
            typeof items.listMinWidth === 'number' && items.listMinWidth >= 180 ? items.listMinWidth : 260
          );
        }
        if (inputListMaxWidth) {
          inputListMaxWidth.value = String(
            typeof items.listMaxWidth === 'number' && items.listMaxWidth >= 240 ? items.listMaxWidth : 640
          );
        }
        updateListWidthStatusUI(items.listCustomWidth);
        updateWallpaperUI(items.customWallpaper);
      }
    }
  );

  const handleModeChange = (e) => {
    const mode = e.target.value;
    chrome.storage?.local?.set?.({ layoutMode: mode });
    updateLayoutModeUI(mode);
  };

  modeAuto?.addEventListener('change', handleModeChange);
  modePortrait?.addEventListener('change', handleModeChange);
  modeDisabled?.addEventListener('change', handleModeChange);

  disableAnimations?.addEventListener('change', (e) => {
    chrome.storage?.local?.set?.({ disableAnimations: e.target.checked });
  });

  toggleListLocked?.addEventListener('change', (e) => {
    chrome.storage?.local?.set?.({ listWidthLocked: e.target.checked });
  });

  resetListWidthBtn?.addEventListener('click', () => {
    chrome.storage?.local?.set?.({ listCustomWidth: null });
    updateListWidthStatusUI(null);
  });

  const saveWidthBounds = () => {
    const minRaw = parseInt(inputListMinWidth?.value || '260', 10);
    const maxRaw = parseInt(inputListMaxWidth?.value || '640', 10);
    const minW = Math.max(180, Math.min(800, Number.isFinite(minRaw) ? minRaw : 260));
    const maxW = Math.max(minW, Math.min(1400, Number.isFinite(maxRaw) ? maxRaw : 640));
    if (inputListMinWidth) inputListMinWidth.value = String(minW);
    if (inputListMaxWidth) inputListMaxWidth.value = String(maxW);
    chrome.storage?.local?.set?.({ listMinWidth: minW, listMaxWidth: maxW });
  };

  inputListMinWidth?.addEventListener('change', saveWidthBounds);
  inputListMaxWidth?.addEventListener('change', saveWidthBounds);

  toggleBottomNavBar?.addEventListener('change', (e) => {
    chrome.storage?.local?.set?.({ bottomNavBar: e.target.checked });
  });

  toggleHideMetaAi?.addEventListener('change', (e) => {
    chrome.storage?.local?.set?.({ hideMetaAiButton: e.target.checked });
  });

  fileInput?.addEventListener('change', async (e) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const file = files[0];

    try {
      const reader = new FileReader();
      reader.onload = async () => {
        const rawDataUrl = reader.result;
        const img = new Image();
        img.onload = () => {
          try {
            const MAX_DIM = 1920;
            let w = img.width;
            let h = img.height;
            if (w > MAX_DIM || h > MAX_DIM) {
              if (w > h) {
                h = Math.round((h * MAX_DIM) / w);
                w = MAX_DIM;
              } else {
                w = Math.round((w * MAX_DIM) / h);
                h = MAX_DIM;
              }
            }
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(img, 0, 0, w, h);
              const processedDataUrl = canvas.toDataURL('image/jpeg', 0.82);
              chrome.storage?.local?.set?.({ customWallpaper: processedDataUrl });
              updateWallpaperUI(processedDataUrl);
            }
          } catch (err) {
            console.error('Failed to process wallpaper canvas:', err);
          }
        };
        img.src = rawDataUrl;
      };
      reader.readAsDataURL(file);
    } catch (err) {
      console.error('Failed to read image file:', err);
    }
    fileInput.value = '';
  });

  clearWallpaperBtn?.addEventListener('click', () => {
    chrome.storage?.local?.set?.({ customWallpaper: '' });
    updateWallpaperUI('');
  });
});
