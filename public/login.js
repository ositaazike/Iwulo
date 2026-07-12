(function () {
  const body = document.body;
  const waNumber = (body.dataset.waNumber || "").replace(/\D/g, "");
  const waConfigured = body.dataset.waConfigured === "true" || waNumber.length > 0;

  const stepType = document.getElementById("step-type");
  const stepPhone = document.getElementById("step-phone");
  const stepWhatsApp = document.getElementById("step-whatsapp");
  const typeButtons = Array.from(document.querySelectorAll(".login-type-card"));
  const phoneInput = document.getElementById("login-phone");
  const phoneError = document.getElementById("login-phone-error");
  const configError = document.getElementById("login-config-error");
  const summary = document.getElementById("login-summary");
  const waLink = document.getElementById("login-wa-link");
  const backBtn = document.getElementById("login-back");
  const nextBtn = document.getElementById("login-next");

  let step = 1;
  let accountType = null;
  let phoneDigits = "";

  const messages = {
    personal: "Hi iwulo — personal account",
    business: "Hi iwulo — business account",
  };

  if (!waConfigured) {
    configError.hidden = false;
    nextBtn.disabled = true;
  }

  function normalizePhone(raw) {
    const digits = raw.replace(/\D/g, "");
    if (!digits) return null;
    if (digits.startsWith("234") && digits.length === 13) return digits;
    if (digits.startsWith("0") && digits.length === 11) return "234" + digits.slice(1);
    if (digits.length === 10 && /^[789]/.test(digits)) return "234" + digits;
    return null;
  }

  function formatPhoneDisplay(digits) {
    if (digits.startsWith("234") && digits.length === 13) {
      return "+234 " + digits.slice(3, 6) + " " + digits.slice(6, 9) + " " + digits.slice(9);
    }
    return digits;
  }

  function setStep(next) {
    step = next;
    stepType.classList.toggle("login-step--active", step === 1);
    stepPhone.classList.toggle("login-step--active", step === 2);
    stepWhatsApp.classList.toggle("login-step--active", step === 3);
    stepPhone.hidden = step !== 2;
    stepWhatsApp.hidden = step !== 3;
    backBtn.hidden = step === 1;
    nextBtn.hidden = step === 3;
    nextBtn.textContent = step === 2 ? "Open WhatsApp" : "Continue";
    updateNextState();
  }

  function updateNextState() {
    if (!waConfigured) {
      nextBtn.disabled = true;
      return;
    }
    if (step === 1) {
      nextBtn.disabled = !accountType;
      return;
    }
    if (step === 2) {
      phoneDigits = normalizePhone(phoneInput.value) || "";
      nextBtn.disabled = !phoneDigits;
      phoneError.hidden = !phoneInput.value.trim() || !!phoneDigits;
    }
  }

  function buildWhatsAppUrl() {
    if (!waNumber || !accountType) return null;
    const text = encodeURIComponent(messages[accountType]);
    return "https://wa.me/" + waNumber + "?text=" + text;
  }

  function renderSummary() {
    const typeLabel = accountType === "business" ? "Business" : "Personal";
    const url = buildWhatsAppUrl();
    summary.innerHTML =
      "<p><strong>Account:</strong> " +
      typeLabel +
      "</p><p><strong>Phone:</strong> " +
      formatPhoneDisplay(phoneDigits) +
      "</p><p><strong>Message:</strong> " +
      messages[accountType] +
      "</p>";

    if (!url) {
      configError.hidden = false;
      waLink.href = "#";
      waLink.setAttribute("aria-disabled", "true");
      waLink.classList.add("btn-disabled");
      return;
    }

    waLink.href = url;
    waLink.removeAttribute("aria-disabled");
    waLink.classList.remove("btn-disabled");
    nextBtn.hidden = true;
    waLink.focus();
  }

  typeButtons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      accountType = btn.dataset.type;
      typeButtons.forEach(function (other) {
        const selected = other === btn;
        other.classList.toggle("login-type-card--selected", selected);
        other.setAttribute("aria-pressed", selected ? "true" : "false");
      });
      updateNextState();
    });
  });

  phoneInput.addEventListener("input", updateNextState);

  backBtn.addEventListener("click", function () {
    if (step === 3) setStep(2);
    else if (step === 2) setStep(1);
  });

  nextBtn.addEventListener("click", function () {
    if (!waConfigured) return;

    if (step === 1 && accountType) {
      setStep(2);
      phoneInput.focus();
      return;
    }
    if (step === 2) {
      phoneDigits = normalizePhone(phoneInput.value) || "";
      if (!phoneDigits) {
        phoneError.hidden = false;
        return;
      }
      const url = buildWhatsAppUrl();
      if (!url) {
        configError.hidden = false;
        return;
      }
      setStep(3);
      renderSummary();
      window.location.href = url;
    }
  });

  setStep(1);
})();
