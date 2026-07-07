(function () {
  const nav = document.getElementById("site-nav");
  const navToggle = document.getElementById("nav-toggle");
  const navMobile = document.getElementById("nav-mobile");
  const sticky = document.getElementById("sticky-cta");
  const hero = document.querySelector(".hero-copy");

  const WA_COPY = {
    en: {
      welcome:
        "Hello! 👋<br /><br />Welcome to <strong>iwulo</strong> ⚡<br /><br />Pay electricity, buy airtime, or get data — all on WhatsApp.<br /><br />Wallet balance: <strong>₦12,500</strong>",
      listTitle: "Buy Services",
      user: "Buy electricity",
    },
    yo: {
      welcome:
        "Pẹlẹ o! 👋<br /><br />Kaabo si <strong>iwulo</strong> ⚡<br /><br />Sanwo iná, ra airtime, tàbí ra data — gbogbo rẹ̀ lórí WhatsApp.<br /><br />Iye owó wallet: <strong>₦12,500</strong>",
      listTitle: "Àwọn Iṣẹ́",
      user: "Ra iná",
    },
    ig: {
      welcome:
        "Ndewo! 👋<br /><br />Nnọọ na <strong>iwulo</strong> ⚡<br /><br />Kwụọ ụgwọ ọkụ, zụta airtime, ma ọ bụ data — niile na WhatsApp.<br /><br />Ego wallet: <strong>₦12,500</strong>",
      listTitle: "Ọrụ Ụgwọ",
      user: "Zụta ọkụ",
    },
    ha: {
      welcome:
        "Sannu! 👋<br /><br />Barka da zuwa <strong>iwulo</strong> ⚡<br /><br />Biya wutar lantarki, sayi airtime, ko data — duka a WhatsApp.<br /><br />Ma'auni na wallet: <strong>₦12,500</strong>",
      listTitle: "Sayi Sabis",
      user: "Sayi wuta",
    },
    pcm: {
      welcome:
        "How far! 👋<br /><br />Welcome to <strong>iwulo</strong> ⚡<br /><br />Pay NEPA bill, buy airtime, or get data — all for WhatsApp.<br /><br />Wallet balance: <strong>₦12,500</strong>",
      listTitle: "Buy Services",
      user: "Buy light",
    },
  };

  function initScreenshots() {
    document.querySelectorAll(".phone-screen--chat").forEach((screen) => {
      const img = screen.querySelector(".wa-screenshot");
      if (!img?.src) return;
      const probe = new Image();
      probe.onload = () => {
        img.hidden = false;
        const fallback = screen.querySelector(".wa-fallback");
        if (fallback) fallback.hidden = true;
      };
      probe.onerror = () => {
        img.remove();
      };
      probe.src = img.src;
    });
  }

  function setHeroLanguage(lang) {
    const copy = WA_COPY[lang] || WA_COPY.en;
    const welcome = document.getElementById("wa-welcome-msg");
    const listHeader = document.querySelector(".wa-list-header");
    const userBubble = document.querySelector(".wa-bubble-out");
    if (welcome) {
      welcome.innerHTML = `${copy.welcome}<span class="wa-time">9:41</span>`;
    }
    if (listHeader) listHeader.textContent = copy.listTitle;
    if (userBubble) {
      userBubble.innerHTML = `${copy.user}<span class="wa-time">9:42 <span class="wa-ticks">✓✓</span></span>`;
    }
  }

  document.querySelectorAll(".hero-lang-orbit .lang-pill[data-lang]").forEach((pill) => {
    pill.addEventListener("click", () => {
      const lang = pill.getAttribute("data-lang");
      document.querySelectorAll(".hero-lang-orbit .lang-pill[data-lang]").forEach((p) => {
        const active = p === pill;
        p.classList.toggle("active", active);
        p.setAttribute("aria-selected", active ? "true" : "false");
      });
      setHeroLanguage(lang);
    });
  });

  if (nav) {
    const onScroll = () => nav.classList.toggle("scrolled", window.scrollY > 20);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  if (navToggle && navMobile) {
    navToggle.addEventListener("click", () => {
      const open = navMobile.hasAttribute("hidden");
      if (open) {
        navMobile.removeAttribute("hidden");
        navToggle.classList.add("open");
        navToggle.setAttribute("aria-expanded", "true");
      } else {
        navMobile.setAttribute("hidden", "");
        navToggle.classList.remove("open");
        navToggle.setAttribute("aria-expanded", "false");
      }
    });

    navMobile.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        navMobile.setAttribute("hidden", "");
        navToggle.classList.remove("open");
        navToggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  if (sticky && hero) {
    const observer = new IntersectionObserver(
      ([entry]) => {
        const show = !entry.isIntersecting;
        sticky.classList.toggle("visible", show);
        document.body.classList.toggle("has-sticky", show);
      },
      { threshold: 0 }
    );
    observer.observe(hero);
  }

  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!prefersReduced) {
    const revealEls = document.querySelectorAll(".reveal");
    const revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("visible");
            revealObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
    );
    revealEls.forEach((el) => revealObserver.observe(el));
  } else {
    document.querySelectorAll(".reveal").forEach((el) => el.classList.add("visible"));
  }

  initScreenshots();
  setHeroLanguage("en");

  async function loadGroceryCatalog() {
    const grid = document.getElementById("grocery-grid");
    if (!grid) return;
    try {
      const res = await fetch("/api/supermarket/products");
      if (!res.ok) {
        grid.innerHTML = "<p class=\"reveal visible\">Grocery catalog available on WhatsApp — message us to shop.</p>";
        return;
      }
      const data = await res.json();
      const products = data.products ?? [];
      if (!products.length) {
        grid.innerHTML = "<p class=\"reveal visible\">Catalog coming soon.</p>";
        return;
      }
      grid.innerHTML = products
        .slice(0, 6)
        .map(
          (p) =>
            `<article class="feature-card reveal visible" style="--card-gradient: linear-gradient(135deg, #047857, #34d399, #059669)">
              <div class="feature-card-body">
                <div class="feature-card-icon">${p.image || "🛒"}</div>
                <h3>${p.name}</h3>
                <p>${p.price} / ${p.unit} · ${p.category} (${p.floor})</p>
              </div>
            </article>`
        )
        .join("");
    } catch {
      grid.innerHTML = "<p class=\"reveal visible\">Shop groceries on WhatsApp — tap Get started above.</p>";
    }
  }

  loadGroceryCatalog();
})();
