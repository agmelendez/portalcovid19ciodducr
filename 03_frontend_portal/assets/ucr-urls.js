/* Resolutor central de rutas locales vs. despliegue web (GitHub Pages / UCR)
 * MEGAREPOSITORIO COVID-19 Costa Rica · CIOdD-UCR
 * 0 dependencias · DOM seguro con textContent · WCAG 2.2 AA
 */
(function () {
  "use strict";

  const DEFAULT_CFG = {
    modo: "auto",
    github_code_base: "",
    kerwa_base_url: "",
    youtube_channel_url: "https://www.youtube.com/@centroinvestigacionobserva465",
    external_assets_base: "",
    contacto_solicitud: "https://odd.ucr.ac.cr/"
  };

  let cfg = Object.assign({}, DEFAULT_CFG);
  const readyCallbacks = [];
  let loaded = false;

  function encodeSegments(rel) {
    return String(rel || "")
      .replace(/^\/+/, "")
      .split("/")
      .map(encodeURIComponent)
      .join("/");
  }

  function isLocalRepo() {
    if (cfg.modo === "local") return true;
    if (cfg.modo === "web") return false;
    try {
      if (window.location.protocol === "file:") return true;
      if (window.location.pathname.indexOf("/07_CONSTRUCCION_PORTAL_WEB/") !== -1) return true;
    } catch (_e) {
      return true;
    }
    return false;
  }

  function localHref(rel) {
    return "../../../" + encodeSegments(rel);
  }

  function cleanBase(u) {
    return String(u || "").trim().replace(/\/+$/, "");
  }

  function resolveAsset(item, kind) {
    const rel = typeof item === "string" ? item : (item && item.rel) || "";
    const yt = item && typeof item === "object" ? String(item.yt || "").trim() : "";
    const extUrl = item && typeof item === "object" ? String(item.url_externa || "").trim() : "";
    const local = isLocalRepo();

    if (kind === "video") {
      if (yt && /^https?:\/\//i.test(yt)) {
        return { href: yt, label: "Ver en YouTube", mode: "youtube", badge: "YouTube" };
      }
      if (local && rel) {
        return { href: localHref(rel), label: "Abrir video local", mode: "local", badge: "Local" };
      }
      if (cleanBase(cfg.youtube_channel_url)) {
        return { href: cleanBase(cfg.youtube_channel_url), label: "Ver en canal YouTube CIOdD", mode: "channel", badge: "YouTube" };
      }
      return { href: null, label: "Enlace YouTube en preparación (Archivo CIOdD)", mode: "pending", badge: "Archivo" };
    }

    if (kind === "gallery") {
      const webPath = item && typeof item === "object" ? String(item.web || "").trim() : "";
      if (webPath) {
        return {
          src: webPath,
          rawHref: local && rel ? localHref(rel) : webPath,
          rawLabel: local ? "Abrir original local" : "Abrir imagen completa",
          mode: local ? "local" : "web"
        };
      }
      const fallback = local && rel ? localHref(rel) : "";
      return { src: fallback, rawHref: fallback, rawLabel: "Abrir imagen", mode: local ? "local" : "pending" };
    }

    if (kind === "code") {
      if (extUrl && /^https?:\/\//i.test(extUrl)) {
        return { href: extUrl, label: "Ver código en línea", mode: "external" };
      }
      const gh = cleanBase(cfg.github_code_base);
      if (!local && gh && rel) {
        return { href: gh + "/" + encodeSegments(rel), label: "Ver en GitHub", mode: "github" };
      }
      if (local && rel) {
        return { href: localHref(rel), label: "Abrir archivo local", mode: "local" };
      }
      if (gh && rel) {
        return { href: gh + "/" + encodeSegments(rel), label: "Ver en GitHub", mode: "github" };
      }
      return { href: null, label: "Repositorio código (GitHub / Zenodo en Fase 5)", mode: "pending" };
    }

    // pdf / resource
    const webAsset = item && typeof item === "object" ? String(item.web || "").trim() : "";
    if (webAsset) {
      return { href: webAsset, label: kind === "pdf" ? "Abrir PDF" : "Abrir recurso", mode: "web" };
    }
    if (extUrl && /^https?:\/\//i.test(extUrl)) {
      return { href: extUrl, label: kind === "pdf" ? "Abrir PDF" : "Abrir recurso", mode: "external" };
    }
    const extBase = cleanBase(cfg.external_assets_base);
    if (!local && extBase && rel) {
      return { href: extBase + "/" + encodeSegments(rel), label: kind === "pdf" ? "Abrir PDF" : "Abrir recurso", mode: "external" };
    }
    if (local && rel) {
      return { href: localHref(rel), label: kind === "pdf" ? "Abrir PDF local" : "Abrir recurso local", mode: "local" };
    }
    const kw = cleanBase(cfg.kerwa_base_url);
    if (kw) {
      return { href: kw, label: "Consultar colección Kérwá-UCR", mode: "kerwa" };
    }
    return { href: null, label: "Archivo documental CIOdD (depósito Kérwá-UCR en Fase 5)", mode: "pending" };
  }

  function renderActionCell(td, res) {
    td.textContent = "";
    if (res.href) {
      const a = document.createElement("a");
      a.className = (res.mode === "youtube" || res.mode === "channel") ? "btn-ucr" : "btn-ucr-sec";
      a.href = res.href;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = res.label;
      td.appendChild(a);
    } else {
      const sp = document.createElement("span");
      sp.className = "badge-estado badge-licencia";
      sp.textContent = res.label;
      td.appendChild(sp);
    }
  }

  function patchStaticRepoLinks() {
    document.querySelectorAll("a[data-repo-rel]").forEach(function (a) {
      const rel = a.getAttribute("data-repo-rel");
      const kind = a.getAttribute("data-asset-kind") || "code";
      const res = resolveAsset({ rel: rel }, kind);
      if (res.href) {
        a.href = res.href;
      } else {
        const sp = document.createElement("span");
        sp.className = "badge-estado badge-licencia";
        sp.textContent = res.label;
        a.replaceWith(sp);
      }
    });
  }

  function onReady(fn) {
    if (loaded) {
      fn(cfg);
    } else {
      readyCallbacks.push(fn);
    }
  }

  function finishLoad() {
    loaded = true;
    patchStaticRepoLinks();
    while (readyCallbacks.length) {
      const fn = readyCallbacks.shift();
      try { fn(cfg); } catch (_e) {}
    }
  }

  if (typeof window.fetch === "function" && window.location.protocol !== "file:") {
    fetch("data/config_entorno.json", { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (data && typeof data === "object") {
          cfg = Object.assign({}, DEFAULT_CFG, data);
        }
      })
      .catch(function () {})
      .finally(finishLoad);
  } else {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", finishLoad);
    } else {
      finishLoad();
    }
  }

  window.UCR_URLS = {
    isLocalRepo: isLocalRepo,
    localHref: localHref,
    resolveAsset: resolveAsset,
    renderActionCell: renderActionCell,
    onReady: onReady,
    getConfig: function () { return cfg; }
  };
})();
