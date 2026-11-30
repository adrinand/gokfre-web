(() => {
  'use strict';

  const REPO = 'adrinand/gokfre';
  const RELEASES_URL = `https://github.com/${REPO}/releases`;
  const API_URL = `https://api.github.com/repos/${REPO}/releases/latest`;

  // Static v1.0.0 links keep the page usable if the API is rate-limited or offline.
  const FALLBACK = {
    version: '1.0.0',
    releaseUrl: `${RELEASES_URL}/tag/v1.0.0`,
    assets: {
      macArm: `${RELEASES_URL}/download/v1.0.0/Gokfre-1.0.0-arm64.dmg`,
      macIntel: `${RELEASES_URL}/download/v1.0.0/Gokfre-1.0.0-x86_64.dmg`,
      linuxX64: `${RELEASES_URL}/download/v1.0.0/Gokfre-1.0.0-x86_64.AppImage`,
      linuxArm: `${RELEASES_URL}/download/v1.0.0/Gokfre-1.0.0-aarch64.AppImage`,
      deb: `${RELEASES_URL}/download/v1.0.0/gokfre_1.0.0_amd64.deb`,
      rpm: `${RELEASES_URL}/download/v1.0.0/gokfre-1.0.0-1.x86_64.rpm`,
    },
  };

  const state = {
    version: FALLBACK.version,
    releaseUrl: FALLBACK.releaseUrl,
    assets: { ...FALLBACK.assets },
  };

  const $ = (id) => document.getElementById(id);
  const primary = $('download-primary');
  const alt = $('download-alt');
  const versionEl = $('release-version');
  const releaseLink = $('release-link');

  // ---- Platform detection ----

  const ua = navigator.userAgent || '';
  const platform = navigator.platform || '';
  const isIPad = /Mac/i.test(platform) && (navigator.maxTouchPoints || 0) > 1;
  const isMac = !isIPad && (/Mac/i.test(platform) || /Macintosh/i.test(ua));
  const isLinux = !isIPad && /Linux/i.test(ua) && !/Android/i.test(ua);
  const isMobile = /Android|iPhone|iPad|iPod/i.test(ua) || isIPad;

  async function detectArch() {
    // Chromium exposes the real CPU architecture here.
    try {
      const uaData = navigator.userAgentData;
      if (uaData && typeof uaData.getHighEntropyValues === 'function') {
        const { architecture } = await uaData.getHighEntropyValues(['architecture']);
        if (architecture === 'arm') return 'arm';
        if (architecture === 'x86') return 'x64';
      }
    } catch (_) {
      /* not supported */
    }

    // Safari reports "Intel" in the UA on Apple Silicon; the GPU string does not.
    try {
      const gl = document.createElement('canvas').getContext('webgl');
      if (gl) {
        const info = gl.getExtension('WEBGL_debug_renderer_info');
        const renderer = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
        if (/Apple\s+M\d|Apple\s+GPU/i.test(renderer)) return 'arm';
        if (/Intel|AMD|Radeon/i.test(renderer)) return 'x64';
      }
    } catch (_) {
      /* not supported */
    }

    if (/arm64|aarch64/i.test(ua)) return 'arm';
    // Most Macs sold since 2020 are Apple Silicon; the other build stays linked.
    return isMac ? 'arm' : 'x64';
  }

  // ---- Rendering ----

  function setPrimary(href, label, meta) {
    primary.href = href;
    primary.querySelector('.btn-label').textContent = label;
    primary.querySelector('.btn-meta').textContent = meta;
  }

  function renderAlt(items) {
    alt.replaceChildren();
    items.forEach((item, index) => {
      if (index > 0) {
        const dot = document.createElement('span');
        dot.className = 'dot';
        dot.setAttribute('aria-hidden', 'true');
        dot.textContent = '·';
        alt.append(dot);
      }
      const link = document.createElement('a');
      link.href = item.href;
      link.textContent = item.label;
      alt.append(link);
    });
  }

  function versionSuffix() {
    return `v${state.version}`;
  }

  function renderMac(arch) {
    const arm = arch === 'arm';
    setPrimary(
      arm ? state.assets.macArm : state.assets.macIntel,
      'Download for macOS',
      `${arm ? 'Apple Silicon' : 'Intel'} · .dmg · ${versionSuffix()}`,
    );
    renderAlt([
      {
        href: arm ? state.assets.macIntel : state.assets.macArm,
        label: arm ? 'Intel Mac (.dmg)' : 'Apple Silicon (.dmg)',
      },
      { href: RELEASES_URL, label: 'All releases' },
    ]);
  }

  function renderLinux(arch) {
    const arm = arch === 'arm';
    setPrimary(
      arm ? state.assets.linuxArm : state.assets.linuxX64,
      'Download for Linux',
      `AppImage · ${arm ? 'aarch64' : 'x86_64'} · ${versionSuffix()}`,
    );
    renderAlt([
      {
        href: arm ? state.assets.linuxX64 : state.assets.linuxArm,
        label: arm ? 'x86_64 (AppImage)' : 'ARM64 (AppImage)',
      },
      { href: state.assets.deb, label: `Debian / Ubuntu (.deb${arm ? ', x86_64' : ''})` },
      { href: state.assets.rpm, label: `Fedora / RHEL (.rpm${arm ? ', x86_64' : ''})` },
      { href: RELEASES_URL, label: 'All releases' },
    ]);
  }

  function renderOther() {
    setPrimary(RELEASES_URL, 'Browse all downloads', `Linux & macOS · ${versionSuffix()}`);
    renderAlt([
      { href: state.assets.macArm, label: 'macOS Apple Silicon (.dmg)' },
      { href: state.assets.macIntel, label: 'macOS Intel (.dmg)' },
      { href: state.assets.linuxX64, label: 'Linux x86_64 (AppImage)' },
      { href: state.assets.linuxArm, label: 'Linux ARM64 (AppImage)' },
      { href: state.assets.deb, label: 'Debian / Ubuntu (.deb)' },
      { href: state.assets.rpm, label: 'Fedora / RHEL (.rpm)' },
    ]);
  }

  function renderForPlatform(arch) {
    if (isMobile || (!isMac && !isLinux)) renderOther();
    else if (isMac) renderMac(arch);
    else renderLinux(arch);

    if (versionEl) versionEl.textContent = versionSuffix();
    if (releaseLink) releaseLink.href = state.releaseUrl;
  }

  // ---- Latest release ----

  function assetUrl(assets, predicate, fallback) {
    const asset = assets.find(predicate);
    return asset && asset.browser_download_url ? asset.browser_download_url : fallback;
  }

  function applyRelease(release) {
    if (!release || !Array.isArray(release.assets)) return;

    const tag =
      typeof release.tag_name === 'string' && release.tag_name
        ? release.tag_name
        : `v${FALLBACK.version}`;
    const assets = release.assets;

    state.version = tag.replace(/^v/, '');
    state.releaseUrl = release.html_url || `${RELEASES_URL}/tag/${tag}`;
    state.assets = {
      macArm: assetUrl(
        assets,
        (a) => /\.dmg$/i.test(a.name) && /arm64/i.test(a.name),
        FALLBACK.assets.macArm,
      ),
      macIntel: assetUrl(
        assets,
        (a) => /\.dmg$/i.test(a.name) && /x86[_-]?64|intel/i.test(a.name),
        FALLBACK.assets.macIntel,
      ),
      linuxX64: assetUrl(
        assets,
        (a) => /\.appimage$/i.test(a.name) && /x86[_-]?64|amd64/i.test(a.name),
        FALLBACK.assets.linuxX64,
      ),
      linuxArm: assetUrl(
        assets,
        (a) => /\.appimage$/i.test(a.name) && /aarch64|arm64/i.test(a.name),
        FALLBACK.assets.linuxArm,
      ),
      deb: assetUrl(assets, (a) => /\.deb$/i.test(a.name), FALLBACK.assets.deb),
      rpm: assetUrl(assets, (a) => /\.rpm$/i.test(a.name), FALLBACK.assets.rpm),
    };
  }

  async function loadLatestRelease() {
    const response = await fetch(API_URL, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!response.ok) throw new Error(`GitHub API returned ${response.status}`);
    return response.json();
  }

  // ---- Screenshots ----

  function initScreenshots() {
    document.querySelectorAll('.shot img').forEach((img) => {
      const shot = img.closest('.shot');
      if (!shot) return;
      const show = () => shot.classList.add('has-image');
      if (img.complete && img.naturalWidth > 0) show();
      else img.addEventListener('load', show);
    });
  }

  async function init() {
    const arch = await detectArch();
    renderForPlatform(arch);

    try {
      const release = await loadLatestRelease();
      applyRelease(release);
      renderForPlatform(arch);
    } catch (_) {
      /* Keep the static v1.0.0 links. */
    }
  }

  const yearEl = $('year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  initScreenshots();
  init();
})();
