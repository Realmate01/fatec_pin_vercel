/*
 * FestMarket — interações do site (somente front-end).
 *
 * Não existe back-end: sacola, favoritos, sessão, pedidos e produtos da
 * parceira ficam salvos no localStorage do navegador para simular um sistema
 * real. Cada página só executa as funções cujos elementos existem nela.
 */
(function () {
  "use strict";

  /* ------------------------------------------------------------------
   * Utilidades
   * ------------------------------------------------------------------ */
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  // Todas as imagens do site ficam na pasta /assets/img.
  const localImage = (file) => `assets/img/${file}`;

  // Dados salvos antes das imagens serem locais ainda apontam para o Unsplash;
  // estas regras trocam esses endereços pelos arquivos da pasta /images.
  const LEGACY_IMAGES = {
    "photo-1530103862676-de8c9debad1d": "baloes-coloridos.jpg",
    "photo-1535254973040-607b474cb50d": "bolo-flores.jpg",
    "photo-1513151233558-d860c5398176": "confete-azul.jpg",
    "photo-1464366400600-7168b8af9bc3": "mesa-festa-azul.jpg",
    "photo-1558636508-e0db3814bd1d": "doces-feliz-aniversario.jpg",
    "photo-1527529482837-4698179dc6ce": "brinde-festa.jpg",
    "photo-1464349095431-e9a21285b5f3": "bolo-colorido.jpg",
    "photo-1654931800100-2ecf6eee7c64": "material-papelaria.jpg",
    "premium_photo-1661306872745-02ef07104a07": "lembrancinhas-festa.jpg",
    "photo-1455390582262-044cdeb277a5": "pinceis-tintas.jpg",
  };
  const migrateImages = (raw) =>
    raw
      .replace(/https:\/\/(?:images|plus)\.unsplash\.com\/((?:premium_)?photo-[\w-]+)\?[^"]*/g, (url, id) =>
        LEGACY_IMAGES[id] ? localImage(LEGACY_IMAGES[id]) : url,
      )
      // Caminhos salvos em versões anteriores da estrutura de pastas.
      .replace(/"(?:\.\.\/)?images\//g, '"assets/img/');

  // Guarda os dados no localStorage; se ele estiver bloqueado, usa a memória.
  const memory = {};
  const store = {
    get(key, fallback) {
      try {
        const raw = window.localStorage.getItem(key);
        if (raw !== null) return JSON.parse(migrateImages(raw));
      } catch (error) {
        /* armazenamento indisponível */
      }
      return key in memory ? memory[key] : fallback;
    },
    set(key, value) {
      memory[key] = value;
      try {
        window.localStorage.setItem(key, JSON.stringify(value));
      } catch (error) {
        /* armazenamento indisponível */
      }
    },
  };

  const money = (value) =>
    "R$ " +
    Number(value || 0)
      .toFixed(2)
      .replace(".", ",")
      .replace(/\B(?=(\d{3})+(?!\d))/g, ".");

  const parseMoney = (text) => {
    const clean = String(text || "")
      .replace(/[^\d,.]/g, "")
      .replace(/\.(?=\d{3}(\D|$))/g, "")
      .replace(",", ".");
    const value = parseFloat(clean);
    return Number.isFinite(value) ? value : 0;
  };

  const escapeHTML = (value) =>
    String(value == null ? "" : value).replace(
      /[&<>"']/g,
      (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char],
    );

  const normalize = (value) =>
    String(value || "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .trim();

  const slugify = (value) =>
    normalize(value)
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");

  const sentenceCase = (value) => {
    const text = String(value || "").trim().toLowerCase();
    return text.charAt(0).toUpperCase() + text.slice(1);
  };

  const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  const today = () => {
    const date = new Date();
    return `${String(date.getDate()).padStart(2, "0")} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
  };

  const plural = (count, singular, pluralForm) => `${count} ${count === 1 ? singular : pluralForm}`;


  const params = new URLSearchParams(window.location.search);

  const replaceUrl = (url) => {
    try {
      window.history.replaceState(null, "", url);
    } catch (error) {
      /* alguns navegadores bloqueiam isso em arquivos locais */
    }
  };

  // Gera uma miniatura quadrada (JPEG) a partir de uma imagem enviada.
  function makeThumbnail(file, size = 480) {
    return new Promise((resolve) => {
      if (!file || !/^image\//.test(file.type)) {
        resolve(null);
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => resolve(null);
      reader.onload = () => {
        const image = new Image();
        image.onerror = () => resolve(null);
        image.onload = () => {
          const side = Math.min(image.width, image.height);
          const canvas = document.createElement("canvas");
          canvas.width = size;
          canvas.height = size;
          canvas
            .getContext("2d")
            .drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, size, size);
          resolve(canvas.toDataURL("image/jpeg", 0.8));
        };
        image.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  /* ------------------------------------------------------------------
   * Avisos (toast) e mensagens entre páginas
   * ------------------------------------------------------------------ */
  function toast(message) {
    let region = $(".toast-region");
    if (!region) {
      region = document.createElement("div");
      region.className = "toast-region";
      region.setAttribute("role", "status");
      region.setAttribute("aria-live", "polite");
      document.body.appendChild(region);
    }
    const item = document.createElement("div");
    item.className = "toast";
    item.innerHTML = '<span aria-hidden="true">✦</span><p></p>';
    $("p", item).textContent = message;
    region.appendChild(item);
    requestAnimationFrame(() => requestAnimationFrame(() => item.classList.add("is-visible")));
    setTimeout(() => {
      item.classList.remove("is-visible");
      setTimeout(() => item.remove(), 300);
    }, 3400);
  }

  // Mensagem que aparece na próxima página carregada (ex.: após login).
  function flash(message) {
    try {
      window.sessionStorage.setItem("fm-flash", message);
    } catch (error) {
      /* sem sessionStorage, a mensagem é ignorada */
    }
  }

  function showFlash() {
    try {
      const message = window.sessionStorage.getItem("fm-flash");
      if (message) {
        window.sessionStorage.removeItem("fm-flash");
        toast(message);
      }
    } catch (error) {
      /* sem sessionStorage */
    }
  }

  /* ------------------------------------------------------------------
   * Dados iniciais (simulam o que viria do servidor)
   * ------------------------------------------------------------------ */
  const DEFAULT_IMAGE = localImage("baloes-coloridos.jpg");

  const seedCart = () => [
    {
      id: "arco-baloes",
      name: "Arco de balões",
      category: "Decoração",
      detail: "Escolha suas cores · 2 m",
      price: 89.9,
      img: localImage("bolo-flores.jpg"),
      qty: 1,
    },
    {
      id: "kit-mesa-posta",
      name: "Kit mesa posta",
      category: "Mesa posta",
      detail: "Personalizado · 12 peças",
      price: 74.9,
      img: localImage("confete-azul.jpg"),
      qty: 1,
    },
  ];

  const seedOrders = () => [
    {
      id: "FM2048",
      date: "18 set 2026",
      status: "A caminho",
      total: 89.9,
      items: [{ name: "Kit decoração alegria", qty: 1, img: localImage("baloes-coloridos.jpg") }],
    },
    {
      id: "FM1982",
      date: "02 ago 2026",
      status: "Entregue",
      total: 74.9,
      items: [{ name: "Kit mesa posta", qty: 1, img: localImage("confete-azul.jpg") }],
    },
  ];

  const SEED_ACCOUNT = { name: "Marina Costa", email: "marina@email.com", phone: "(11) 99999-0000", birthday: "" };

  const seedPartnerProducts = () => [
    {
      id: "p-bolo",
      name: "Bolo de celebração",
      category: "Confeitaria",
      price: 129.9,
      stock: 8,
      status: "published",
      updated: "18 set 2026",
      description: "Do seu jeitinho · 15 cm",
      img: localImage("bolo-colorido.jpg"),
    },
    {
      id: "p-arco",
      name: "Arco de balões",
      category: "Decoração",
      price: 89.9,
      stock: 2,
      status: "published",
      updated: "16 set 2026",
      description: "Escolha suas cores · 2 m",
      img: localImage("bolo-flores.jpg"),
    },
    {
      id: "p-mesa",
      name: "Kit mesa posta",
      category: "Mesa posta",
      price: 74.9,
      stock: 15,
      status: "draft",
      updated: "12 set 2026",
      description: "Personalizado · 12 peças",
      img: localImage("confete-azul.jpg"),
    },
    {
      id: "p-topo",
      name: "Topo de bolo personalizado",
      category: "Lembrancinhas",
      price: 39.9,
      stock: 0,
      status: "paused",
      updated: "08 set 2026",
      description: "Nome + idade · Acrílico",
      img: localImage("brinde-festa.jpg"),
    },
  ];

  /* ------------------------------------------------------------------
   * Sessão (login simulado)
   * ------------------------------------------------------------------ */
  const getAccounts = () => store.get("fm-accounts", null) || { [SEED_ACCOUNT.email]: { ...SEED_ACCOUNT } };

  function currentUser() {
    const email = store.get("fm-session", null);
    return email ? getAccounts()[email] || null : null;
  }

  function saveAccount(account, previousEmail) {
    const accounts = getAccounts();
    if (previousEmail && previousEmail !== account.email) delete accounts[previousEmail];
    accounts[account.email] = { ...accounts[account.email], ...account };
    store.set("fm-accounts", accounts);
    return accounts[account.email];
  }

  function login(account) {
    const saved = saveAccount(account);
    store.set("fm-session", saved.email);
    return saved;
  }

  const logout = () => store.set("fm-session", null);

  const firstName = (name) => String(name || "").trim().split(/\s+/)[0] || "";

  const initials = (name) =>
    String(name || "")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((part) => part[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "FM";

  const nameFromEmail = (email) =>
    email
      .split("@")[0]
      .split(/[._-]+/)
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ");

  // Só aceita páginas internas como destino após o login.
  const safeNext = (value) => (value && /^[a-z0-9-]+\.html(#[\w-]+)?$/i.test(value) ? value : null);

  /* ------------------------------------------------------------------
   * Sacola
   * ------------------------------------------------------------------ */
  const getCart = () => store.get("fm-cart", null) || seedCart();
  const cartCount = (cart = getCart()) => cart.reduce((sum, item) => sum + item.qty, 0);
  const cartSubtotal = (cart = getCart()) => cart.reduce((sum, item) => sum + item.price * item.qty, 0);

  function updateCartBadges() {
    const count = cartCount();
    $$("[data-cart-count]").forEach((badge) => {
      badge.textContent = count;
    });
    $$(".cart-button").forEach((button) => {
      button.setAttribute("aria-label", `Sacola com ${plural(count, "item", "itens")}`);
    });
  }

  function saveCart(cart) {
    store.set("fm-cart", cart);
    updateCartBadges();
  }

  function addToCart(product, qty = 1) {
    const cart = getCart();
    const existing = cart.find((item) => item.id === product.id);
    if (existing) existing.qty += qty;
    else cart.push({ ...product, qty });
    saveCart(cart);
    toast(`${product.name} foi adicionado à sacola.`);
  }

  // Lê as informações de um cartão de produto direto do HTML.
  function productFromCard(card) {
    const priceEl = $(".product-buy strong, .market-product-info > div strong", card);
    const detailEl = $(".product-info p, .market-product-info > span, .maker-product-card > div > p", card);
    const labelEl = $(".market-product-info > p", card);
    const image = $("img", card);
    return {
      id: card.dataset.id,
      name: $("h3", card).textContent.trim(),
      category: card.dataset.label || (labelEl ? sentenceCase(labelEl.textContent.split("·")[0]) : "Celebração"),
      detail: detailEl ? detailEl.textContent.trim() : "",
      price: parseMoney(priceEl ? priceEl.textContent : 0),
      img: image ? image.getAttribute("src") : DEFAULT_IMAGE,
    };
  }

  /* ------------------------------------------------------------------
   * Favoritos
   * ------------------------------------------------------------------ */
  const getFavorites = () => store.get("fm-favorites", []);
  const isFavorite = (id) => getFavorites().some((item) => item.id === id);

  function toggleFavorite(product) {
    const favorites = getFavorites();
    const index = favorites.findIndex((item) => item.id === product.id);
    if (index > -1) {
      favorites.splice(index, 1);
      toast(`${product.name} saiu dos seus favoritos.`);
    } else {
      favorites.push(product);
      toast(`${product.name} foi salvo nos favoritos.`);
    }
    store.set("fm-favorites", favorites);
    syncFavoriteButtons();
  }

  function syncFavoriteButtons() {
    $$("[data-favorite]").forEach((button) => {
      const card = button.closest("[data-id]");
      const active = Boolean(card) && isFavorite(card.dataset.id);
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
      button.textContent = active ? "♥" : "♡";
    });
  }

  /* ------------------------------------------------------------------
   * Validação de formulários
   * ------------------------------------------------------------------ */
  const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function isFieldValid(field) {
    const value = field.value.trim();
    if (!value) return !field.required;
    if (field.type === "email" && !EMAIL_PATTERN.test(value)) return false;
    if (field.minLength > 0 && value.length < field.minLength) return false;
    if (field.pattern && !new RegExp(`^(?:${field.pattern})$`).test(value)) return false;
    if ("money" in field.dataset && !(parseMoney(value) > 0)) return false;
    if (field.type === "number" && field.min !== "" && Number(value) < Number(field.min)) return false;
    return true;
  }

  // Valida os campos de "scope" e mostra a mensagem no [data-form-error] do formulário.
  function validate(scope, form = scope) {
    let firstInvalid = null;
    $$("input, select, textarea", scope).forEach((field) => {
      if (["file", "checkbox", "search", "hidden"].includes(field.type) || field.disabled) return;
      const valid = isFieldValid(field);
      field.classList.toggle("is-invalid", !valid);
      if (valid) field.removeAttribute("aria-invalid");
      else field.setAttribute("aria-invalid", "true");
      if (!valid && !firstInvalid) firstInvalid = field;
    });
    const error = $("[data-form-error]", form);
    if (error) error.textContent = firstInvalid ? firstInvalid.dataset.error || "Confira os campos destacados." : "";
    if (firstInvalid) firstInvalid.focus();
    return !firstInvalid;
  }

  function clearValidation(form) {
    $$(".is-invalid", form).forEach((field) => {
      field.classList.remove("is-invalid");
      field.removeAttribute("aria-invalid");
    });
    const error = $("[data-form-error]", form);
    if (error) error.textContent = "";
  }

  // Máscaras simples de telefone e data.
  function applyMask(input) {
    const digits = input.value.replace(/\D/g, "");
    if (input.dataset.mask === "phone") {
      const d = digits.slice(0, 11);
      if (d.length > 6) input.value = `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
      else if (d.length > 2) input.value = `(${d.slice(0, 2)}) ${d.slice(2)}`;
      else input.value = d;
    } else if (input.dataset.mask === "date") {
      const d = digits.slice(0, 8);
      input.value = [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join("/");
    }
  }

  function initFieldHelpers() {
    document.addEventListener("input", (event) => {
      const field = event.target;
      if (!(field instanceof HTMLElement)) return;
      if (field.dataset.mask && !String(event.inputType || "").startsWith("delete")) applyMask(field);
      if (field.classList.contains("is-invalid") && isFieldValid(field)) {
        field.classList.remove("is-invalid");
        field.removeAttribute("aria-invalid");
      }
    });
    document.addEventListener("change", (event) => {
      const field = event.target;
      if (field.classList && field.classList.contains("is-invalid") && isFieldValid(field)) {
        field.classList.remove("is-invalid");
        field.removeAttribute("aria-invalid");
      }
    });
    // Formata valores em reais ao sair do campo (ex.: 89.9 -> 89,90).
    document.addEventListener(
      "blur",
      (event) => {
        const field = event.target;
        if (field.dataset && "money" in field.dataset && parseMoney(field.value) > 0) {
          field.value = money(parseMoney(field.value)).replace("R$ ", "");
        }
      },
      true,
    );

    // Mostra o nome dos arquivos escolhidos nos campos de upload.
    $$('input[type="file"]').forEach((input) => {
      const label = input.closest("label");
      const hint = label && $("small", label);
      if (!hint) return;
      hint.dataset.original = hint.textContent;
      input.addEventListener("change", () => {
        const files = Array.from(input.files || []);
        label.classList.toggle("has-file", files.length > 0);
        hint.textContent = files.length
          ? files.length === 1
            ? `Selecionado: ${files[0].name}`
            : `${files.length} arquivos: ${files.map((file) => file.name).join(", ")}`
          : hint.dataset.original;
      });
    });
    document.addEventListener("reset", (event) => {
      $$('input[type="file"]', event.target).forEach((input) => {
        const label = input.closest("label");
        const hint = label && $("small", label);
        if (label) label.classList.remove("has-file");
        if (hint && hint.dataset.original) hint.textContent = hint.dataset.original;
      });
    });
  }

  /* ------------------------------------------------------------------
   * Cabeçalho (menu, conta, busca) e cliques globais
   * ------------------------------------------------------------------ */
  function initHeader() {
    const header = $(".site-header");
    if (!header) return;

    const toggle = $(".menu-toggle", header);
    const setMenu = (open) => {
      header.classList.toggle("nav-open", open);
      if (toggle) {
        toggle.setAttribute("aria-expanded", String(open));
        toggle.setAttribute("aria-label", open ? "Fechar menu" : "Abrir menu");
      }
    };
    if (toggle) {
      toggle.addEventListener("click", () => setMenu(!header.classList.contains("nav-open")));
      document.addEventListener("click", (event) => {
        if (!header.contains(event.target)) setMenu(false);
      });
      document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && header.classList.contains("nav-open")) {
          setMenu(false);
          toggle.focus();
        }
      });
      $$(".main-nav a", header).forEach((link) => link.addEventListener("click", () => setMenu(false)));
    }

    // "Minha conta" leva ao login ou à conta, conforme a sessão.
    const user = currentUser();
    const page = window.location.pathname.split("/").pop() || "index.html";
    $$("[data-account-link]", header).forEach((link) => {
      link.href = user ? "conta.html" : "login.html";
      link.setAttribute("aria-label", user ? `Minha conta (${user.name})` : "Entrar na minha conta");
      if (page === "conta.html" || page === "login.html") {
        link.classList.add("active");
        link.setAttribute("aria-current", "page");
      }
    });
    if (page === "carrinho.html") {
      $$(".cart-button", header).forEach((link) => {
        link.classList.add("active");
        link.setAttribute("aria-current", "page");
      });
    }

    // A lupa leva à busca do catálogo; na própria página, só foca o campo.
    $$(".search-button", header).forEach((button) => {
      button.addEventListener("click", (event) => {
        const input = document.getElementById("busca");
        if (!input) return;
        event.preventDefault();
        input.scrollIntoView({ behavior: "smooth", block: "center" });
        input.focus({ preventScroll: true });
      });
    });
  }

  function initGlobalClicks() {
    document.addEventListener("click", (event) => {
      const favorite = event.target.closest("[data-favorite]");
      if (favorite) {
        event.preventDefault();
        const card = favorite.closest("[data-id]");
        if (card) toggleFavorite(productFromCard(card));
        return;
      }

      const add = event.target.closest("[data-add-to-cart]");
      if (add) {
        event.preventDefault();
        const card = add.closest("[data-id]");
        if (!card) return;
        addToCart(productFromCard(card));
        if (!add.dataset.originalHtml) add.dataset.originalHtml = add.innerHTML;
        add.classList.add("is-added");
        add.innerHTML = 'Adicionado <span aria-hidden="true">✓</span>';
        clearTimeout(Number(add.dataset.timer));
        add.dataset.timer = String(
          setTimeout(() => {
            add.classList.remove("is-added");
            add.innerHTML = add.dataset.originalHtml;
          }, 1600),
        );
        return;
      }

      const logoutLink = event.target.closest("[data-logout]");
      if (logoutLink) {
        logout();
        flash("Você saiu da sua conta. Até a próxima celebração!");
      }
    });
  }

  /* ------------------------------------------------------------------
   * Página inicial
   * ------------------------------------------------------------------ */
  function initHomeTabs() {
    const tabs = $$("[data-home-tab]");
    if (!tabs.length) return;
    const cards = $$(".catalog-card[data-category]");
    const empty = $("[data-home-empty]");
    const emptyLink = empty && $("a", empty);

    tabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        const category = tab.dataset.homeTab;
        tabs.forEach((item) => {
          item.classList.toggle("selected", item === tab);
          item.setAttribute("aria-pressed", String(item === tab));
        });
        let visible = 0;
        cards.forEach((card) => {
          const show = category === "todos" || card.dataset.category === category;
          card.hidden = !show;
          if (show) visible += 1;
        });
        if (empty) {
          empty.hidden = visible > 0;
          if (emptyLink) emptyLink.href = `catalogo.html?categoria=${category}#produtos`;
        }
      });
    });
  }

  function initCustomize() {
    const form = $("[data-customize-form]");
    if (!form) return;
    const steps = $$("[data-step]", form);
    const indicators = $$("[data-step-indicator]", form);
    const next = $("[data-step-next]", form);
    const back = $("[data-step-back]", form);
    const summary = $("[data-customize-summary]", form);
    const field = (id) => document.getElementById(id);
    let current = 1;

    function readForm() {
      const quantity = Math.max(1, parseInt(field("product-quantity").value, 10) || 1);
      const date = field("event-date").value;
      const files = Array.from(field("product-image").files || []);
      return {
        name: field("product-name").value.trim(),
        price: parseMoney(field("product-price").value),
        category: field("product-category").value,
        description: field("product-description").value.trim(),
        quantity,
        theme: field("event-theme").value.trim(),
        personalization: field("event-personalization").value.trim(),
        date: date ? date.split("-").reverse().join("/") : "",
        files,
      };
    }

    function renderSummary() {
      const data = readForm();
      const rows = [
        ["Produto", data.name],
        ["Categoria", data.category],
        ["Preço estimado", `${money(data.price)} / un.`],
        ["Quantidade", plural(data.quantity, "unidade", "unidades")],
        ["Tema e cores", data.theme],
        ["Personalização", data.personalization || "—"],
        ["Data da festa", data.date || "A combinar"],
        ["Referências", data.files.length ? plural(data.files.length, "arquivo", "arquivos") : "Nenhuma"],
        ["Total estimado", money(data.price * data.quantity)],
      ];
      summary.innerHTML = rows.map(([term, value]) => `<dt>${term}</dt><dd>${escapeHTML(value)}</dd>`).join("");
    }

    function showStep(step) {
      current = step;
      steps.forEach((item) => {
        item.hidden = Number(item.dataset.step) !== step;
      });
      indicators.forEach((item) => {
        const value = Number(item.dataset.stepIndicator);
        item.classList.toggle("active", value === step);
        item.classList.toggle("done", value < step);
      });
      back.hidden = step === 1;
      next.innerHTML =
        step === 3 ? 'Adicionar à sacola <span aria-hidden="true">✓</span>' : 'Continuar criação <span aria-hidden="true">→</span>';
      if (step === 3) renderSummary();
      clearValidation(form);
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const stepEl = steps[current - 1];
      if (!validate(stepEl, form)) return;
      if (current < 3) {
        showStep(current + 1);
        const firstField = $("input, select, textarea", steps[current - 1]);
        if (firstField) firstField.focus();
        return;
      }
      const data = readForm();
      const thumbnail = await makeThumbnail(data.files[0], 240);
      const detail = [data.theme, data.personalization, data.date && `Festa em ${data.date}`].filter(Boolean).join(" · ");
      addToCart(
        {
          id: `custom-${Date.now()}`,
          name: data.name,
          category: `${data.category} · Personalizado`,
          detail,
          price: data.price,
          img: thumbnail || DEFAULT_IMAGE,
        },
        data.quantity,
      );
      form.reset();
      showStep(1);
    });

    back.addEventListener("click", () => showStep(Math.max(1, current - 1)));
    showStep(1);
  }

  /* ------------------------------------------------------------------
   * Catálogo
   * ------------------------------------------------------------------ */
  const CATEGORY_NAMES = {
    todos: "todos os produtos",
    decoracao: "Decoração",
    lembrancinhas: "Lembrancinhas",
    papelaria: "Papelaria",
    "mesa-posta": "Mesa posta",
  };

  function catalogCardHTML(product) {
    const name = escapeHTML(product.name);
    return `
      <article class="market-product-card" data-id="${escapeHTML(product.id)}" data-category="${slugify(product.category)}">
        <div class="market-product-image"><img src="${escapeHTML(product.img || DEFAULT_IMAGE)}" alt="${name}"><span class="market-tag market-tag-new">NOVO</span><button type="button" data-favorite aria-pressed="false" aria-label="Favoritar ${name}">♡</button></div>
        <div class="market-product-info"><p>${escapeHTML(product.category.toUpperCase())} · ATELIÊ DA PRI</p><h3>${name}</h3><span>${escapeHTML(product.description || "Feito à mão com carinho")}</span><div><strong>${money(product.price)}</strong><span class="market-card-actions"><button class="market-add" type="button" data-add-to-cart aria-label="Adicionar ${name} à sacola">Adicionar <span aria-hidden="true">+</span></button><a href="portfolio-parceira.html" aria-label="Conhecer produto ${name}">↗</a></span></div></div>
      </article>`;
  }

  function initCatalog() {
    const grid = $("[data-catalog-grid]");
    if (!grid) return;

    // Produtos criados e publicados pela parceira também aparecem na loja.
    (store.get("fm-partner-products", null) || [])
      .filter((product) => product.custom && product.status === "published")
      .forEach((product) => grid.insertAdjacentHTML("beforeend", catalogCardHTML(product)));

    const cards = $$(".market-product-card", grid);
    cards.forEach((card, index) => {
      card.dataset.order = String(index);
    });

    const categoryLinks = $$("[data-filter]");
    const search = $("#busca");
    const sort = $("[data-sort]");
    const count = $("[data-result-count]");
    const label = $("[data-filter-label]");
    const empty = $("[data-catalog-empty]");
    const clearButtons = $$("[data-clear-filters]");
    const note = $("[data-selection-note]");

    const state = {
      category: CATEGORY_NAMES[params.get("categoria")] ? params.get("categoria") : "todos",
      query: params.get("q") || "",
      sort: "popular",
    };
    search.value = state.query;

    const priceOf = (card) => parseMoney($(".market-product-info > div strong", card).textContent);
    const sorters = {
      popular: (a, b) => a.dataset.order - b.dataset.order,
      "price-asc": (a, b) => priceOf(a) - priceOf(b),
      "price-desc": (a, b) => priceOf(b) - priceOf(a),
      name: (a, b) => $("h3", a).textContent.localeCompare($("h3", b).textContent, "pt-BR"),
    };

    function apply() {
      const query = normalize(state.query);
      let visible = 0;
      cards.forEach((card) => {
        const matchesCategory = state.category === "todos" || card.dataset.category === state.category;
        const matchesQuery = !query || normalize(card.textContent).includes(query);
        card.hidden = !(matchesCategory && matchesQuery);
        if (!card.hidden) visible += 1;
      });
      cards.slice().sort(sorters[state.sort]).forEach((card) => grid.appendChild(card));

      count.textContent = plural(visible, "produto", "produtos");
      label.textContent =
        CATEGORY_NAMES[state.category] + (state.query ? ` com “${state.query}”` : "");
      empty.hidden = visible > 0;
      const filtered = state.category !== "todos" || Boolean(query);
      clearButtons.forEach((button) => {
        if (!button.closest("[data-catalog-empty]")) button.hidden = !filtered;
      });
      if (note) note.hidden = filtered;

      categoryLinks.forEach((link) => {
        const selected = link.dataset.filter === state.category;
        link.classList.toggle("selected", selected);
        if (selected) link.setAttribute("aria-current", "true");
        else link.removeAttribute("aria-current");
      });

      const urlParams = new URLSearchParams();
      if (state.category !== "todos") urlParams.set("categoria", state.category);
      if (state.query) urlParams.set("q", state.query);
      const queryString = urlParams.toString();
      replaceUrl(`${window.location.pathname}${queryString ? `?${queryString}` : ""}${window.location.hash}`);
    }

    categoryLinks.forEach((link) => {
      link.addEventListener("click", (event) => {
        event.preventDefault();
        state.category = link.dataset.filter;
        apply();
        $("#produtos").scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });

    let searchTimer;
    search.addEventListener("input", () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        state.query = search.value.trim();
        apply();
      }, 150);
    });
    search.closest("form").addEventListener("submit", (event) => {
      event.preventDefault();
      state.query = search.value.trim();
      apply();
    });

    sort.addEventListener("change", () => {
      state.sort = sort.value;
      apply();
    });

    clearButtons.forEach((button) => {
      button.addEventListener("click", () => {
        state.category = "todos";
        state.query = "";
        search.value = "";
        apply();
        $("#produtos").scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });

    apply();
    syncFavoriteButtons();
    if (window.location.hash === "#busca") {
      search.scrollIntoView({ block: "center" });
      search.focus({ preventScroll: true });
    }
  }

  /* ------------------------------------------------------------------
   * Sacola (carrinho.html)
   * ------------------------------------------------------------------ */
  const FREE_SHIPPING_FROM = 150;
  const SHIPPING_PRICE = 19.9;

  const getOrders = () => store.get("fm-orders", null) || seedOrders();

  function initCart() {
    const page = $("[data-cart-page]");
    if (!page) return;
    const list = $("[data-cart-items]", page);
    const layout = $("[data-cart-layout]", page);
    const emptyState = $("[data-cart-empty]", page);
    const confirmation = $("[data-cart-confirmation]", page);
    const checkout = $("[data-checkout]", page);
    const user = currentUser();

    if (user) checkout.innerHTML = 'Finalizar pedido <span aria-hidden="true">→</span>';

    function render() {
      const cart = getCart();
      const count = cartCount(cart);
      const subtotal = cartSubtotal(cart);
      const shipping = subtotal >= FREE_SHIPPING_FROM ? 0 : SHIPPING_PRICE;

      layout.hidden = cart.length === 0;
      emptyState.hidden = cart.length > 0 || !confirmation.hidden;
      $("[data-cart-heading-count]", page).textContent = `(${count})`;

      list.innerHTML = cart
        .map((item) => {
          const name = escapeHTML(item.name);
          return `
          <article class="shopping-cart-item" data-cart-id="${escapeHTML(item.id)}">
            <img src="${escapeHTML(item.img || DEFAULT_IMAGE)}" alt="${name}">
            <div class="shopping-cart-product">
              <p class="eyebrow">${escapeHTML(String(item.category || "").toUpperCase())}</p>
              <h3>${name}</h3>
              <p>${escapeHTML(item.detail)}</p>
            </div>
            <div class="cart-item-controls">
              <div class="quantity-control" role="group" aria-label="Quantidade de ${name}">
                <button type="button" data-qty="-1" aria-label="Diminuir quantidade de ${name}">−</button>
                <span aria-live="polite">${item.qty}</span>
                <button type="button" data-qty="1" aria-label="Aumentar quantidade de ${name}">+</button>
              </div>
              <strong class="cart-line-price">${money(item.price * item.qty)}</strong>
              <button class="cart-remove" type="button" data-remove aria-label="Remover ${name} da sacola">×</button>
            </div>
          </article>`;
        })
        .join("");

      $("[data-summary-subtotal]", page).textContent = money(subtotal);
      const shippingEl = $("[data-summary-shipping]", page);
      shippingEl.textContent = shipping ? money(shipping) : "Grátis";
      shippingEl.classList.toggle("summary-free", !shipping);
      const note = $("[data-shipping-note]", page);
      note.classList.toggle("is-pending", Boolean(shipping));
      note.innerHTML = shipping
        ? `<span aria-hidden="true">✦</span> Faltam ${money(FREE_SHIPPING_FROM - subtotal)} para ganhar frete grátis`
        : '<span aria-hidden="true">✓</span> Frete grátis para este pedido';
      $("[data-summary-total]", page).textContent = money(subtotal + shipping);
    }

    list.addEventListener("click", (event) => {
      const row = event.target.closest("[data-cart-id]");
      if (!row) return;
      const cart = getCart();
      const item = cart.find((entry) => entry.id === row.dataset.cartId);
      if (!item) return;

      const qtyButton = event.target.closest("[data-qty]");
      if (qtyButton) {
        item.qty += Number(qtyButton.dataset.qty);
        if (item.qty < 1) {
          cart.splice(cart.indexOf(item), 1);
          toast(`${item.name} foi removido da sacola.`);
        }
        saveCart(cart);
        render();
        // Mantém o foco no mesmo botão quando o uso é pelo teclado.
        const sameButton = $(`[data-cart-id="${CSS.escape(item.id)}"] [data-qty="${qtyButton.dataset.qty}"]`, list);
        if (sameButton && event.detail === 0) sameButton.focus();
        return;
      }
      if (event.target.closest("[data-remove]")) {
        cart.splice(cart.indexOf(item), 1);
        saveCart(cart);
        render();
        toast(`${item.name} foi removido da sacola.`);
      }
    });

    checkout.addEventListener("click", () => {
      const cart = getCart();
      if (!cart.length) return;
      if (!currentUser()) {
        flash("Entre na sua conta para finalizar o pedido.");
        window.location.href = "login.html?next=carrinho.html";
        return;
      }
      const subtotal = cartSubtotal(cart);
      const total = subtotal + (subtotal >= FREE_SHIPPING_FROM ? 0 : SHIPPING_PRICE);
      const orders = getOrders();
      const lastNumber = orders.reduce((max, order) => Math.max(max, parseInt(order.id.replace(/\D/g, ""), 10) || 0), 2048);
      const order = {
        id: `FM${lastNumber + 1}`,
        date: today(),
        status: "Em preparação",
        total,
        items: cart.map((item) => ({ name: item.name, qty: item.qty, img: item.img })),
      };
      orders.unshift(order);
      store.set("fm-orders", orders);
      saveCart([]);
      confirmation.hidden = false;
      $("[data-order-id]", confirmation).textContent = `#${order.id}`;
      $("[data-order-total]", confirmation).textContent = money(total);
      render();
      confirmation.scrollIntoView({ behavior: "smooth", block: "center" });
      toast(`Pedido #${order.id} confirmado!`);
    });

    render();
  }

  /* ------------------------------------------------------------------
   * Login, cadastro e recuperação de senha
   * ------------------------------------------------------------------ */
  function initLogin() {
    const form = $("[data-login-form]");
    if (!form) return;
    const next = safeNext(params.get("next")) || "conta.html";
    const email = $("#email", form);
    const remember = $("#remember", form);

    const remembered = store.get("fm-remember", "");
    if (remembered) {
      email.value = remembered;
      remember.checked = true;
    }

    const user = currentUser();
    const intro = $(".auth-intro");
    if (user && intro) {
      intro.innerHTML = `Você já entrou como <strong>${escapeHTML(user.name)}</strong>. <a class="text-link" href="conta.html">Ir para minha conta <span>→</span></a>`;
    }

    function finishLogin(account, message) {
      const saved = login(account);
      flash(message.replace("{nome}", firstName(saved.name)));
      window.location.href = next;
    }

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!validate(form)) return;
      const address = email.value.trim().toLowerCase();
      store.set("fm-remember", remember.checked ? address : "");
      const existing = getAccounts()[address];
      finishLogin(existing || { name: nameFromEmail(address), email: address, phone: "", birthday: "" }, "Que bom ter você de volta, {nome}!");
    });

    const google = $("[data-google-login]");
    if (google) {
      google.addEventListener("click", () => {
        const existing = getAccounts()[SEED_ACCOUNT.email];
        finishLogin(existing || SEED_ACCOUNT, "Conectado com Google. Olá, {nome}!");
      });
    }

    const signupToggle = $("[data-signup-toggle]");
    const signupBlock = $("#cadastro");
    const signupForm = $("[data-signup-form]");
    if (signupToggle && signupBlock && signupForm) {
      const openSignup = () => {
        signupBlock.hidden = false;
        signupToggle.setAttribute("aria-expanded", "true");
        signupBlock.scrollIntoView({ behavior: "smooth", block: "start" });
        $("input", signupForm).focus({ preventScroll: true });
      };
      signupToggle.addEventListener("click", () => {
        if (signupBlock.hidden) openSignup();
        else {
          signupBlock.hidden = true;
          signupToggle.setAttribute("aria-expanded", "false");
        }
      });
      if (window.location.hash === "#cadastro") openSignup();

      signupForm.addEventListener("submit", (event) => {
        event.preventDefault();
        if (!validate(signupForm)) return;
        const address = $("#signup-email", signupForm).value.trim().toLowerCase();
        if (getAccounts()[address]) {
          $("[data-form-error]", signupForm).textContent = "Já existe uma conta com este e-mail. Entre usando o formulário acima.";
          return;
        }
        finishLogin(
          { name: $("#signup-name", signupForm).value.trim(), email: address, phone: "", birthday: "" },
          "Conta criada com sucesso. Boas-vindas, {nome}!",
        );
      });
    }
  }

  function initRecovery() {
    const form = $("[data-recovery-form]");
    if (!form) return;
    const success = $("[data-form-success]");
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!validate(form)) return;
      const address = $("#recovery-email", form).value.trim();
      $("[data-success-email]", success).textContent = address;
      success.hidden = false;
      $("button[type='submit']", form).innerHTML = 'Reenviar instruções <span aria-hidden="true">→</span>';
      toast("Instruções enviadas! Confira sua caixa de entrada.");
    });
  }

  /* ------------------------------------------------------------------
   * Minha conta
   * ------------------------------------------------------------------ */
  const STATUS_CLASS = { "A caminho": "", Entregue: "delivered", "Em preparação": "preparing" };

  function initAccount() {
    const page = $("[data-account-page]");
    if (!page) return;
    let user = currentUser();
    if (!user) {
      flash("Entre na sua conta para ver seus dados e pedidos.");
      window.location.replace("login.html?next=conta.html");
      return;
    }

    const form = $("[data-profile-form]", page);
    const fields = {
      name: $("#full-name", form),
      email: $("#account-email", form),
      phone: $("#phone", form),
      birthday: $("#birthday", form),
    };

    function renderUser() {
      $$("[data-user-name]").forEach((el) => {
        el.textContent = user.name;
      });
      $$("[data-user-email]").forEach((el) => {
        el.textContent = user.email;
      });
      $$("[data-user-initials]").forEach((el) => {
        el.textContent = initials(user.name);
      });
      $$("[data-user-first-name]").forEach((el) => {
        el.textContent = firstName(user.name);
      });
      Object.keys(fields).forEach((key) => {
        fields[key].value = user[key] || "";
      });
    }

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!validate(form)) return;
      const updated = {
        name: fields.name.value.trim(),
        email: fields.email.value.trim().toLowerCase(),
        phone: fields.phone.value.trim(),
        birthday: fields.birthday.value.trim(),
      };
      if (updated.email !== user.email && getAccounts()[updated.email]) {
        $("[data-form-error]", form).textContent = "Este e-mail já está em uso por outra conta.";
        fields.email.focus();
        return;
      }
      user = saveAccount(updated, user.email);
      store.set("fm-session", user.email);
      renderUser();
      toast("Seus dados foram salvos.");
    });

    function renderOrders() {
      const list = $("[data-orders-list]", page);
      const orders = getOrders();
      list.innerHTML = orders.length
        ? orders
            .map((order) => {
              const first = order.items[0] || { name: "Pedido", img: DEFAULT_IMAGE };
              const extra = order.items.length - 1;
              const title = extra > 0 ? `${first.name} + ${plural(extra, "item", "itens")}` : first.name;
              return `
              <article class="order-row">
                <img src="${escapeHTML(first.img || DEFAULT_IMAGE)}" alt="${escapeHTML(first.name)}">
                <div><strong>${escapeHTML(title)}</strong><small>Pedido #${escapeHTML(order.id)} · ${escapeHTML(order.date)}</small></div>
                <span class="order-status ${STATUS_CLASS[order.status] || ""}">${escapeHTML(order.status)}</span>
                <strong class="order-price">${money(order.total)}</strong>
              </article>`;
            })
            .join("")
        : '<p class="account-empty">Você ainda não fez pedidos. <a class="text-link" href="catalogo.html">Explorar catálogo <span>→</span></a></p>';
    }

    function renderFavorites() {
      const list = $("[data-favorites-list]", page);
      const favorites = getFavorites();
      list.innerHTML = favorites.length
        ? favorites
            .map((item) => {
              const name = escapeHTML(item.name);
              return `
              <article class="order-row favorite-row" data-favorite-id="${escapeHTML(item.id)}">
                <img src="${escapeHTML(item.img || DEFAULT_IMAGE)}" alt="${name}">
                <div><strong>${name}</strong><small>${escapeHTML(item.category)} · ${escapeHTML(item.detail)}</small></div>
                <strong class="order-price">${money(item.price)}</strong>
                <div class="favorite-actions">
                  <button class="button button-outline button-small" type="button" data-favorite-add aria-label="Adicionar ${name} à sacola">Adicionar à sacola</button>
                  <button class="favorite-remove" type="button" data-favorite-remove aria-label="Remover ${name} dos favoritos">♥</button>
                </div>
              </article>`;
            })
            .join("")
        : '<p class="account-empty">Toque no ♡ dos produtos para guardar seus preferidos aqui. <a class="text-link" href="catalogo.html">Ver catálogo <span>→</span></a></p>';
    }

    $("[data-favorites-list]", page).addEventListener("click", (event) => {
      const row = event.target.closest("[data-favorite-id]");
      if (!row) return;
      const item = getFavorites().find((entry) => entry.id === row.dataset.favoriteId);
      if (!item) return;
      if (event.target.closest("[data-favorite-add]")) addToCart(item);
      if (event.target.closest("[data-favorite-remove]")) {
        toggleFavorite(item);
        renderFavorites();
      }
    });

    // Destaca no menu lateral a seção visível.
    const menuLinks = $$('.account-menu a[href^="#"]', page);
    const setActive = (id) =>
      menuLinks.forEach((link) => link.classList.toggle("active", link.getAttribute("href") === `#${id}`));
    menuLinks.forEach((link) => link.addEventListener("click", () => setActive(link.getAttribute("href").slice(1))));
    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver(
        (entries) => entries.forEach((entry) => entry.isIntersecting && setActive(entry.target.id)),
        { rootMargin: "-40% 0px -55% 0px" },
      );
      menuLinks.forEach((link) => {
        const section = document.getElementById(link.getAttribute("href").slice(1));
        if (section) observer.observe(section);
      });
    }

    renderUser();
    renderOrders();
    renderFavorites();
  }

  /* ------------------------------------------------------------------
   * Contato
   * ------------------------------------------------------------------ */
  function initContact() {
    const form = $("[data-contact-form]");
    if (!form) return;
    const user = currentUser();
    if (user) {
      $("#contact-name", form).value = user.name;
      $("#contact-email", form).value = user.email;
    }
    // Após o envio, a pessoa volta para a página inicial e vê a confirmação lá.
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!validate(form)) return;
      const name = firstName($("#contact-name", form).value);
      flash(`Mensagem enviada, ${name}! Responderemos em até 1 dia útil.`);
      window.location.href = "index.html";
    });
  }

  /* ------------------------------------------------------------------
   * Botões "Voltar"
   * Voltam para a página anterior do site; se a pessoa chegou por um link
   * externo ou abriu a página direto, seguem o href (destino padrão).
   * ------------------------------------------------------------------ */
  function initBackLinks() {
    $$("[data-back]").forEach((link) => {
      link.addEventListener("click", (event) => {
        let cameFromSite = false;
        try {
          cameFromSite = Boolean(document.referrer) && new URL(document.referrer).origin === window.location.origin;
        } catch (error) {
          cameFromSite = false;
        }
        if (cameFromSite && window.history.length > 1) {
          event.preventDefault();
          window.history.back();
        }
      });
    });
  }

  /* ------------------------------------------------------------------
   * Gestão da parceira
   * ------------------------------------------------------------------ */
  const STATUS_LABEL = { published: "Publicado", draft: "Rascunho", paused: "Pausado" };
  const LOW_STOCK = 3;

  function initPartner() {
    const page = $("[data-partner-page]");
    if (!page) return;

    let products = store.get("fm-partner-products", null) || seedPartnerProducts();
    const persist = () => store.set("fm-partner-products", products);

    const tbody = $("[data-partner-rows]", page);
    const search = $("#product-search", page);
    const filterButtons = $$("[data-status-filter]", page);
    const form = $("[data-partner-form]", page);
    const formSection = $("#novo-produto", page);
    const title = $("#new-product-title", page);
    const modeLabel = $("[data-form-mode]", page);
    const cancel = $("[data-cancel-edit]", form);
    const fields = {
      name: $("#new-product-name", form),
      category: $("#new-product-category", form),
      price: $("#new-product-price", form),
      stock: $("#new-product-stock", form),
      description: $("#new-product-description", form),
      image: $("#new-product-image", form),
    };
    let filter = "all";
    let editingId = null;
    let pendingImage = null;

    function rowHTML(product) {
      const name = escapeHTML(product.name);
      const stock = product.stock <= LOW_STOCK ? `<span class="stock-low">${product.stock} un.</span>` : `${product.stock} un.`;
      const toggleLabel = { published: "Pausar", paused: "Reativar", draft: "Publicar" }[product.status];
      return `
        <tr data-row-id="${escapeHTML(product.id)}"${product.id === editingId ? ' class="is-editing"' : ""}>
          <td><div class="partner-product"><img src="${escapeHTML(product.img || DEFAULT_IMAGE)}" alt=""><span><strong>${name}</strong><small>Atualizado em ${escapeHTML(product.updated)}</small></span></div></td>
          <td>${escapeHTML(product.category)}</td>
          <td>${money(product.price)}</td>
          <td>${stock}</td>
          <td><span class="product-status ${product.status}">${STATUS_LABEL[product.status]}</span></td>
          <td>
            <div class="product-actions">
              <button class="product-action" type="button" data-action="edit" aria-label="Editar ${name}">Editar</button>
              <button class="product-action" type="button" data-action="toggle" aria-label="${toggleLabel} ${name}">${toggleLabel}</button>
              <button class="product-action is-danger" type="button" data-action="delete" aria-label="Excluir ${name}">Excluir</button>
            </div>
          </td>
        </tr>`;
    }

    function render() {
      const query = normalize(search.value);
      const rows = products.filter(
        (product) =>
          (filter === "all" || product.status === filter) &&
          (!query || normalize(`${product.name} ${product.category}`).includes(query)),
      );
      tbody.innerHTML = rows.length
        ? rows.map(rowHTML).join("")
        : '<tr class="partner-empty-row"><td colspan="6">Nenhum produto encontrado com esses filtros.</td></tr>';

      const countBy = (status) => products.filter((product) => product.status === status).length;
      filterButtons.forEach((button) => {
        const status = button.dataset.statusFilter;
        $("span", button).textContent = status === "all" ? products.length : countBy(status);
      });
      const pad = (value) => String(value).padStart(2, "0");
      $("[data-stat='published']", page).textContent = pad(countBy("published"));
      $("[data-stat='draft']", page).textContent = pad(countBy("draft"));
      $("[data-stat='low']", page).textContent = pad(products.filter((product) => product.stock <= LOW_STOCK).length);
      $("[data-products-total]", page).textContent = `${plural(products.length, "item", "itens")} no catálogo`;
    }

    function resetForm() {
      editingId = null;
      pendingImage = null;
      form.reset();
      clearValidation(form);
      title.textContent = "Adicionar produto";
      modeLabel.textContent = "NOVO CADASTRO";
      cancel.hidden = true;
      render();
    }

    function startEdit(product) {
      editingId = product.id;
      pendingImage = null;
      form.reset();
      clearValidation(form);
      fields.name.value = product.name;
      fields.category.value = product.category;
      fields.price.value = money(product.price).replace("R$ ", "");
      fields.stock.value = product.stock;
      fields.description.value = product.description || "";
      title.textContent = "Editar produto";
      modeLabel.textContent = "EDITANDO";
      cancel.hidden = false;
      render();
      formSection.scrollIntoView({ behavior: "smooth", block: "start" });
      fields.name.focus({ preventScroll: true });
    }

    function saveProduct(status) {
      // Para publicar, todos os dados de venda são obrigatórios.
      const publishing = status === "published";
      fields.category.required = publishing;
      fields.price.required = publishing;
      fields.stock.required = publishing;
      const valid = validate(form);
      fields.category.required = false;
      fields.price.required = false;
      fields.stock.required = false;
      if (!valid) return;

      const existing = products.find((product) => product.id === editingId);
      const product = {
        id: existing ? existing.id : `p-${Date.now()}`,
        name: fields.name.value.trim(),
        category: fields.category.value || "Sem categoria",
        price: parseMoney(fields.price.value),
        stock: Math.max(0, parseInt(fields.stock.value, 10) || 0),
        description: fields.description.value.trim(),
        status,
        updated: today(),
        img: pendingImage || (existing && existing.img) || DEFAULT_IMAGE,
        custom: existing ? Boolean(existing.custom) : true,
      };
      if (existing) products[products.indexOf(existing)] = product;
      else products.unshift(product);
      persist();
      toast(
        publishing
          ? `${product.name} foi publicado e já aparece na loja.`
          : `Rascunho de ${product.name} salvo.`,
      );
      resetForm();
      $("#products-title", page).scrollIntoView({ behavior: "smooth", block: "start" });
    }

    tbody.addEventListener("click", (event) => {
      const button = event.target.closest("[data-action]");
      if (!button) return;
      const row = button.closest("[data-row-id]");
      const product = products.find((item) => item.id === row.dataset.rowId);
      if (!product) return;
      const action = button.dataset.action;

      if (action === "edit") startEdit(product);

      if (action === "toggle") {
        if (product.status === "draft" && !(product.price > 0 && product.category !== "Sem categoria")) {
          toast("Complete categoria e preço antes de publicar.");
          startEdit(product);
          return;
        }
        product.status = product.status === "published" ? "paused" : "published";
        product.updated = today();
        persist();
        render();
        toast(product.status === "published" ? `${product.name} está visível na loja.` : `${product.name} foi pausado.`);
      }

      if (action === "delete") {
        if (!window.confirm(`Excluir “${product.name}”? Essa ação não pode ser desfeita.`)) return;
        products = products.filter((item) => item.id !== product.id);
        persist();
        if (editingId === product.id) resetForm();
        else render();
        toast(`${product.name} foi excluído.`);
      }
    });

    filterButtons.forEach((button) => {
      button.addEventListener("click", () => {
        filter = button.dataset.statusFilter;
        filterButtons.forEach((item) => {
          item.classList.toggle("selected", item === button);
          item.setAttribute("aria-pressed", String(item === button));
        });
        render();
      });
    });
    search.addEventListener("input", render);

    fields.image.addEventListener("change", async () => {
      pendingImage = await makeThumbnail(fields.image.files[0], 480);
    });

    $$("[data-save-status]", form).forEach((button) => {
      button.addEventListener("click", () => saveProduct(button.dataset.saveStatus));
    });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      saveProduct("published");
    });
    cancel.addEventListener("click", () => {
      resetForm();
      toast("Edição cancelada.");
    });
    $$('a[href="#novo-produto"]').forEach((link) =>
      link.addEventListener("click", () => {
        if (editingId) resetForm();
        setTimeout(() => fields.name.focus({ preventScroll: true }), 350);
      }),
    );

    render();
  }

  /* ------------------------------------------------------------------
   * Inicialização
   * ------------------------------------------------------------------ */
  function init() {
    initHeader();
    initGlobalClicks();
    initFieldHelpers();
    updateCartBadges();
    syncFavoriteButtons();
    initHomeTabs();
    initCustomize();
    initCatalog();
    initCart();
    initLogin();
    initRecovery();
    initAccount();
    initContact();
    initPartner();
    initBackLinks();
    showFlash();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
