(function () {
  const nav = document.getElementById("site-nav");
  const navToggle = document.getElementById("nav-toggle");
  const navMobile = document.getElementById("nav-mobile");
  const sticky = document.getElementById("sticky-cta");
  const hero = document.querySelector(".hero-media-copy");

  const WA_COPY = {
    en: {
      welcome:
        "Hello! 👋<br /><br /><strong>iwulo</strong> — your money assistant on WhatsApp.<br /><br />💳 Wallet · <strong>₦12,500</strong>",
      listTitle: "What would you like to do?",
      rows: [
        ["💸", "Pay a bill", "Light, airtime, data & more"],
        ["📊", "Plan my money", "Budget & savings"],
        ["📈", "Track spending", "History & totals"],
      ],
      user: "Pay a bill",
    },
    yo: {
      welcome:
        "Pẹlẹ o! 👋<br /><br /><strong>iwulo</strong> — olùrànlọwọ owó rẹ lórí WhatsApp.<br /><br />💳 Wallet · <strong>₦12,500</strong>",
      listTitle: "Kí ni o fẹ́ ṣe?",
      rows: [
        ["💸", "Sanwo", "Iná, airtime, data & bẹ́ẹ̀ bẹ́ẹ̀"],
        ["📊", "Plan owó", "Budget & savings"],
        ["📈", "Wo iṣẹlẹ", "History & totals"],
      ],
      user: "Sanwo",
    },
    ig: {
      welcome:
        "Ndewo! 👋<br /><br /><strong>iwulo</strong> — onye enyemaka ego gị na WhatsApp.<br /><br />💳 Wallet · <strong>₦12,500</strong>",
      listTitle: "Kedu ihe ị chọrọ?",
      rows: [
        ["💸", "Kwụọ ụgwọ", "Ọkụ, airtime, data & ndị ọzọ"],
        ["📊", "Plan ego", "Budget & savings"],
        ["📈", "Lelee mmefu", "History & totals"],
      ],
      user: "Kwụọ ụgwọ",
    },
    ha: {
      welcome:
        "Sannu! 👋<br /><br /><strong>iwulo</strong> — mataimakin kuɗi a WhatsApp.<br /><br />💳 Wallet · <strong>₦12,500</strong>",
      listTitle: "Me kuke so?",
      rows: [
        ["💸", "Biya", "Wuta, airtime, data & sauran"],
        ["📊", "Plan kuɗi", "Budget & savings"],
        ["📈", "Bi sawan kuɗi", "History & totals"],
      ],
      user: "Biya",
    },
    pcm: {
      welcome:
        "How far! 👋<br /><br /><strong>iwulo</strong> — your money assistant for WhatsApp.<br /><br />💳 Wallet · <strong>₦12,500</strong>",
      listTitle: "Wetin you wan do?",
      rows: [
        ["💸", "Pay bill", "Light, airtime, data & more"],
        ["📊", "Plan money", "Budget & savings"],
        ["📈", "Track spend", "History & totals"],
      ],
      user: "Pay bill",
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
    const listMsg = document.querySelector(".wa-list-msg");
    const userBubble = document.querySelector(".wa-bubble-out");
    if (welcome) {
      welcome.innerHTML = `${copy.welcome}<span class="wa-time">9:41</span>`;
    }
    if (listHeader) listHeader.textContent = copy.listTitle;
    if (listMsg && copy.rows) {
      const rows = listMsg.querySelectorAll(".wa-list-row");
      copy.rows.forEach((row, i) => {
        if (!rows[i]) return;
        rows[i].innerHTML = `<span>${row[0]}</span> ${row[1]} <small>${row[2]}</small>`;
      });
    }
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
    const onScroll = () => {
      const scrolled = window.scrollY > 48;
      nav.classList.toggle("scrolled", scrolled);
    };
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
    document.querySelectorAll(".feature-strip, .cap-card, .step-item, .security-card, .testimonial-card, .faq-item").forEach(
      (el, idx) => {
        el.style.transitionDelay = `${Math.min((idx % 6) * 45, 225)}ms`;
      }
    );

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
})();
