/* ==========================================================================
   LOMAGUNDI & FORESTAL PHARMACIES — SITE SCRIPT
   Vanilla JS, no dependencies. Every feature guards for element existence
   so this single file can be shared safely across every page.
   ========================================================================== */
(function () {
  "use strict";

  /* ------------------------------------------------------------------------
     0. Preloader
     ------------------------------------------------------------------------ */
  window.addEventListener("load", function () {
    var pre = document.querySelector(".preloader");
    if (pre) {
      setTimeout(function () {
        pre.classList.add("is-hidden");
      }, 150);
    }
  });

  /* ------------------------------------------------------------------------
     1. Footer year
     ------------------------------------------------------------------------ */
  document.querySelectorAll("[data-year]").forEach(function (el) {
    el.textContent = new Date().getFullYear();
  });

  /* ------------------------------------------------------------------------
     2. Theme toggle (persisted, respects system preference on first visit)
     ------------------------------------------------------------------------ */
  (function themeInit() {
    var root = document.documentElement;
    var stored = null;
    try {
      stored = localStorage.getItem("lfp-theme");
    } catch (e) {
      /* localStorage unavailable (private mode) — fall back silently */
    }
    var prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    var initial = stored || (prefersDark ? "dark" : "light");
    if (initial === "dark") root.setAttribute("data-theme", "dark");

    document.querySelectorAll("[data-theme-toggle]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var isDark = root.getAttribute("data-theme") === "dark";
        if (isDark) {
          root.removeAttribute("data-theme");
        } else {
          root.setAttribute("data-theme", "dark");
        }
        try {
          localStorage.setItem("lfp-theme", isDark ? "light" : "dark");
        } catch (e) {
          /* ignore */
        }
      });
    });
  })();

  /* ------------------------------------------------------------------------
     3. Sticky header shadow on scroll
     ------------------------------------------------------------------------ */
  var header = document.querySelector(".site-header");
  function onScrollHeader() {
    if (!header) return;
    if (window.scrollY > 12) {
      header.classList.add("is-scrolled");
    } else {
      header.classList.remove("is-scrolled");
    }
  }
  document.addEventListener("scroll", onScrollHeader, { passive: true });
  onScrollHeader();

  /* ------------------------------------------------------------------------
     4. Mobile nav toggle
     ------------------------------------------------------------------------ */
  var navToggle = document.querySelector("[data-nav-toggle]");
  var navLinks = document.querySelector("[data-nav-links]");
  var navScrim = document.querySelector("[data-nav-scrim]");

  function closeNav() {
    if (!navLinks) return;
    navLinks.classList.remove("is-open");
    if (navScrim) navScrim.classList.remove("is-open");
    if (navToggle) {
      navToggle.setAttribute("aria-expanded", "false");
      navToggle.classList.remove("is-active");
    }
    document.body.style.overflow = "";
  }
  function openNav() {
    if (!navLinks) return;
    navLinks.classList.add("is-open");
    if (navScrim) navScrim.classList.add("is-open");
    if (navToggle) {
      navToggle.setAttribute("aria-expanded", "true");
      navToggle.classList.add("is-active");
    }
    document.body.style.overflow = "hidden";
  }
  if (navToggle && navLinks) {
    navToggle.addEventListener("click", function () {
      var isOpen = navLinks.classList.contains("is-open");
      if (isOpen) {
        closeNav();
      } else {
        openNav();
      }
    });
  }
  if (navScrim) navScrim.addEventListener("click", closeNav);
  document.querySelectorAll("[data-nav-links] a").forEach(function (a) {
    a.addEventListener("click", closeNav);
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") closeNav();
  });

  /* ------------------------------------------------------------------------
     5. Active nav link (based on current file name)
     ------------------------------------------------------------------------ */
  (function markActive() {
    var path = window.location.pathname.split("/").pop() || "index.html";
    document.querySelectorAll("[data-nav-links] a, .footer-links a").forEach(function (a) {
      var href = (a.getAttribute("href") || "").split("/").pop();
      if (href === path || (path === "" && href === "index.html")) {
        a.classList.add("active");
      }
    });
  })();

  /* ------------------------------------------------------------------------
     6. Reveal-on-scroll (IntersectionObserver)
     ------------------------------------------------------------------------ */
  (function revealInit() {
    var items = document.querySelectorAll(".reveal");
    if (!items.length) return;
    if (!("IntersectionObserver" in window)) {
      items.forEach(function (el) {
        el.classList.add("is-visible");
      });
      return;
    }
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.15, rootMargin: "0px 0px -40px 0px" }
    );
    items.forEach(function (el) {
      io.observe(el);
    });
  })();

  /* ------------------------------------------------------------------------
     7. Animated stat counters
     ------------------------------------------------------------------------ */
  (function countersInit() {
    var counters = document.querySelectorAll("[data-count]");
    if (!counters.length) return;

    function animate(el) {
      var target = parseFloat(el.getAttribute("data-count"));
      var suffix = el.getAttribute("data-suffix") || "";
      var decimals = el.getAttribute("data-decimals") ? parseInt(el.getAttribute("data-decimals"), 10) : 0;
      var duration = 1400;
      var start = null;

      function step(ts) {
        if (start === null) start = ts;
        var progress = Math.min((ts - start) / duration, 1);
        var eased = 1 - Math.pow(1 - progress, 3);
        var value = target * eased;
        el.textContent = value.toFixed(decimals) + suffix;
        if (progress < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    }

    if (!("IntersectionObserver" in window)) {
      counters.forEach(animate);
      return;
    }
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            animate(entry.target);
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.6 }
    );
    counters.forEach(function (el) {
      io.observe(el);
    });
  })();

  /* ------------------------------------------------------------------------
     8. Filter bars (Shop + Gallery) — data-filter-group / data-filter-target
     ------------------------------------------------------------------------ */
  document.querySelectorAll("[data-filter-group]").forEach(function (group) {
    var targetSelector = group.getAttribute("data-filter-group");
    var items = document.querySelectorAll(targetSelector);
    var noResults = document.querySelector(group.getAttribute("data-empty-target") || "");

    group.querySelectorAll(".filter-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        group.querySelectorAll(".filter-btn").forEach(function (b) {
          b.classList.remove("active");
          b.setAttribute("aria-selected", "false");
        });
        btn.classList.add("active");
        btn.setAttribute("aria-selected", "true");
        var value = btn.getAttribute("data-filter");
        var visibleCount = 0;

        items.forEach(function (item) {
          var cats = (item.getAttribute("data-category") || "").split(" ");
          var show = value === "all" || cats.indexOf(value) !== -1;
          if (show) {
            item.style.display = "";
            visibleCount++;
            requestAnimationFrame(function () {
              item.classList.remove("is-hidden-fade");
            });
          } else {
            item.classList.add("is-hidden-fade");
            item.style.display = "none";
          }
        });

        if (noResults) {
          noResults.classList.toggle("is-visible", visibleCount === 0);
        }
      });
    });
  });

  /* ------------------------------------------------------------------------
     9. Lightbox gallery — data-lightbox-group
     ------------------------------------------------------------------------ */
  (function lightboxInit() {
    var triggers = Array.prototype.slice.call(document.querySelectorAll("[data-lightbox]"));
    var lightbox = document.querySelector(".lightbox");
    if (!triggers.length || !lightbox) return;

    var imgEl = lightbox.querySelector("img");
    var captionEl = lightbox.querySelector(".lightbox-caption");
    var currentIndex = 0;

    function openAt(index) {
      currentIndex = (index + triggers.length) % triggers.length;
      var trigger = triggers[currentIndex];
      var full = trigger.getAttribute("data-lightbox") || trigger.querySelector("img").src;
      var caption = trigger.getAttribute("data-caption") || "";
      imgEl.src = full;
      imgEl.alt = caption;
      if (captionEl) captionEl.textContent = caption;
      lightbox.classList.add("is-open");
      document.body.style.overflow = "hidden";
    }
    function close() {
      lightbox.classList.remove("is-open");
      document.body.style.overflow = "";
      imgEl.src = "";
    }

    triggers.forEach(function (trigger, index) {
      trigger.addEventListener("click", function (e) {
        e.preventDefault();
        openAt(index);
      });
    });

    var closeBtn = lightbox.querySelector(".lightbox-close");
    var prevBtn = lightbox.querySelector(".lightbox-nav.prev");
    var nextBtn = lightbox.querySelector(".lightbox-nav.next");
    if (closeBtn) closeBtn.addEventListener("click", close);
    if (prevBtn) prevBtn.addEventListener("click", function () { openAt(currentIndex - 1); });
    if (nextBtn) nextBtn.addEventListener("click", function () { openAt(currentIndex + 1); });

    lightbox.addEventListener("click", function (e) {
      if (e.target === lightbox) close();
    });
    document.addEventListener("keydown", function (e) {
      if (!lightbox.classList.contains("is-open")) return;
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") openAt(currentIndex + 1);
      if (e.key === "ArrowLeft") openAt(currentIndex - 1);
    });
  })();

  /* ------------------------------------------------------------------------
     10. FAQ accordion
     ------------------------------------------------------------------------ */
  document.querySelectorAll(".faq-item").forEach(function (item) {
    var question = item.querySelector(".faq-question");
    var answer = item.querySelector(".faq-answer");
    if (!question || !answer) return;
    question.addEventListener("click", function () {
      var isOpen = item.classList.contains("is-open");
      item.closest(".faq-list").querySelectorAll(".faq-item").forEach(function (other) {
        other.classList.remove("is-open");
        other.querySelector(".faq-answer").style.maxHeight = null;
        other.querySelector(".faq-question").setAttribute("aria-expanded", "false");
      });
      if (!isOpen) {
        item.classList.add("is-open");
        answer.style.maxHeight = answer.scrollHeight + "px";
        question.setAttribute("aria-expanded", "true");
      }
    });
  });

  /* ------------------------------------------------------------------------
     11. Back-to-top button
     ------------------------------------------------------------------------ */
  var backToTop = document.querySelector(".back-to-top");
  if (backToTop) {
    document.addEventListener(
      "scroll",
      function () {
        backToTop.classList.toggle("is-visible", window.scrollY > 480);
      },
      { passive: true }
    );
    backToTop.addEventListener("click", function () {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  /* ------------------------------------------------------------------------
     12. Contact form — client validation + progressive enhancement submit
     ------------------------------------------------------------------------ */
  document.querySelectorAll("[data-validate-form]").forEach(function (form) {
    var alertBox = form.querySelector(".form-alert");

    function setError(field, message) {
      var wrap = field.closest(".field");
      if (!wrap) return;
      wrap.classList.add("has-error");
      var msg = wrap.querySelector(".error-msg");
      if (msg) msg.textContent = message;
    }
    function clearError(field) {
      var wrap = field.closest(".field");
      if (!wrap) return;
      wrap.classList.remove("has-error");
    }
    function showAlert(type, message) {
      if (!alertBox) return;
      alertBox.textContent = message;
      alertBox.classList.remove("success", "error");
      alertBox.classList.add(type, "is-visible");
      alertBox.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    function validate() {
      var valid = true;
      form.querySelectorAll("[required]").forEach(function (field) {
        clearError(field);
        var value = field.value.trim();
        if (!value) {
          setError(field, "This field is required.");
          valid = false;
          return;
        }
        if (field.type === "email") {
          var emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
          if (!emailPattern.test(value)) {
            setError(field, "Please enter a valid email address.");
            valid = false;
          }
        }
        if (field.hasAttribute("data-phone")) {
          var digits = value.replace(/[^0-9]/g, "");
          if (digits.length < 7) {
            setError(field, "Please enter a valid phone number.");
            valid = false;
          }
        }
      });
      return valid;
    }

    form.querySelectorAll("input, textarea, select").forEach(function (field) {
      field.addEventListener("input", function () {
        clearError(field);
      });
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (alertBox) alertBox.classList.remove("is-visible");

      // Honeypot check — if filled, silently "succeed" without sending anywhere
      var honeypot = form.querySelector('input[name="website"]');
      if (honeypot && honeypot.value) {
        showAlert("success", "Thank you! Your message has been received.");
        form.reset();
        return;
      }

      if (!validate()) {
        showAlert("error", "Please fix the highlighted fields and try again.");
        return;
      }

      var submitBtn = form.querySelector('[type="submit"]');
      var originalLabel = submitBtn ? submitBtn.innerHTML : "";
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = "Sending…";
      }

      var action = form.getAttribute("action");
      var formData = new FormData(form);

      fetch(action, { method: "POST", body: formData, headers: { "X-Requested-With": "XMLHttpRequest" } })
        .then(function (response) {
          if (!response.ok) {
            throw new Error("Server responded with an error");
          }
          return response.json().catch(function () {
            return { message: "Thank you! Your message has been sent." };
          });
        })
        .then(function (data) {
          showAlert("success", data.message || "Thank you! Your message has been sent — our team will be in touch shortly.");
          form.reset();
        })
        .catch(function () {
          showAlert(
            "error",
            "We could not reach the server (this page may be running without PHP hosting). Please call or WhatsApp us directly — see the contact details alongside this form."
          );
        })
        .finally(function () {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = originalLabel;
          }
        });
    });
  });

  /* ------------------------------------------------------------------------
     13. Newsletter form (front-end only demo — no backend wired)
     ------------------------------------------------------------------------ */
  document.querySelectorAll(".newsletter-form").forEach(function (form) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var input = form.querySelector("input[type='email']");
      if (input && input.value) {
        input.value = "";
        input.placeholder = "Thanks — you're on the list!";
      }
    });
  });

  /* ------------------------------------------------------------------------
     14. AI assistant dock — server-side OpenRouter chat.

     The OpenRouter API key lives in a Railway environment variable and is
     handled by chat-handler.php. The browser never sees the key.
     ------------------------------------------------------------------------ */
  (function chatDock() {
    var dock = document.querySelector("[data-chat-dock]");
    var toggle = document.querySelector("[data-chat-toggle]");
    if (!dock || !toggle) return;

    var closeBtn = dock.querySelector("[data-chat-close]");
    var body = dock.querySelector(".chat-dock-body");
    var note = dock.querySelector(".chat-dock-note");
    var API_URL = "chat-handler.php";
    var MODEL_KEY = "pharmacyChatModel";
    var messages = [];
    var modelsLoaded = false;

    if (!body) return;
    body.innerHTML =
      '<section class="chat-conversation" data-chat-conversation>' +
        '<div class="chat-toolbar">' +
          '<span data-chat-model-label>Pharmacy assistant</span>' +
          '<span class="chat-toolbar-right">' +
            '<span class="chat-model-dot" data-chat-model-dot hidden></span>' +
            '<label class="sr-only" for="chat-model">Assistant model</label>' +
            '<select class="chat-model-select" id="chat-model" data-chat-model hidden></select>' +
          '</span>' +
        '</div>' +
        '<div class="chat-messages" data-chat-messages aria-live="polite"></div>' +
        '<form class="chat-composer" data-chat-form>' +
          '<label class="sr-only" for="chat-message">Message</label>' +
          '<textarea id="chat-message" data-chat-input rows="1" maxlength="1200" placeholder="Ask about branches, hours or products…" required></textarea>' +
          '<button data-chat-send type="submit" aria-label="Send message"><i class="bi bi-send-fill"></i></button>' +
        '</form>' +
      '</section>';

    if (note) {
      note.textContent =
        "General information only — medicine advice must be confirmed with a pharmacist or doctor.";
    }

    var messageList = body.querySelector("[data-chat-messages]");
    var form = body.querySelector("[data-chat-form]");
    var input = body.querySelector("[data-chat-input]");
    var sendBtn = body.querySelector("[data-chat-send]");
    var modelSelect = body.querySelector("[data-chat-model]");
    var modelLabel = body.querySelector("[data-chat-model-label]");
    var modelDot = body.querySelector("[data-chat-model-dot]");

    function paintModelDot() {
      if (!modelDot || !modelSelect || modelSelect.hidden || !modelSelect.options.length) return;
      var option = modelSelect.selectedOptions[0];
      var paid = option ? /\bpaid\b/i.test(option.textContent || "") : false;
      modelDot.classList.toggle("is-paid", paid);
      modelDot.hidden = false;
      modelDot.setAttribute("title", paid ? "Paid model — uses key credit" : "Free model");
    }

    function storedModel() {
      try {
        return window.localStorage.getItem(MODEL_KEY) || "";
      } catch (err) {
        return "";
      }
    }

    function rememberModel(value) {
      try {
        window.localStorage.setItem(MODEL_KEY, value);
      } catch (err) {
        /* Private browsing — the choice just won't persist. */
      }
    }

    /* The picker is filled from the server's list of currently-free models rather
       than a hard-coded set, because OpenRouter retires free models regularly. */
    function loadModels() {
      if (modelsLoaded || !modelSelect) return;
      modelsLoaded = true;

      fetch(API_URL + "?models=1")
        .then(function (response) { return response.json(); })
        .then(function (payload) {
          if (payload.pinned) return;
          var list = Array.isArray(payload.models) ? payload.models : [];
          if (list.length < 2) return;

          var saved = storedModel();
          var hasSaved = false;

          list.forEach(function (item) {
            if (!item || typeof item.id !== "string") return;
            var option = document.createElement("option");
            option.value = item.id;
            /* Catalogue names arrive as "Vendor: Model Name (free)". Both halves are
               redundant here — drop them so the free/paid tag still fits on a phone. */
            var label = (item.name || item.id)
              .replace(/\s*\(free\)\s*$/i, "")
              .replace(/^[^:]{1,20}:\s*/, "");
            option.textContent = label + (item.paid ? " — paid" : " — free");
            if (item.id === saved) {
              option.selected = true;
              hasSaved = true;
            }
            modelSelect.appendChild(option);
          });

          if (!modelSelect.options.length) return;
          if (!hasSaved) modelSelect.selectedIndex = 0;

          modelSelect.hidden = false;
          if (modelLabel) modelLabel.textContent = "Model";
          paintModelDot();
        })
        .catch(function () {
          /* Picker stays hidden; the server still answers with its own default. */
        });
    }

    if (modelSelect) {
      modelSelect.addEventListener("change", function () {
        rememberModel(modelSelect.value);
        paintModelDot();
      });
    }

    function addMessage(role, text, pending) {
      var item = document.createElement("div");
      item.className = "chat-message chat-message-" + role + (pending ? " is-pending" : "");
      item.textContent = text;
      messageList.appendChild(item);
      messageList.scrollTop = messageList.scrollHeight;
      return item;
    }

    function openDock() {
      dock.classList.add("is-open");
      dock.removeAttribute("aria-hidden");
      toggle.classList.add("is-active");
      toggle.setAttribute("aria-expanded", "true");
      toggle.setAttribute("aria-label", "Close the pharmacy assistant");
      if (!messages.length) {
        addMessage(
          "assistant",
          "Hello! I can help with branch details, opening hours, services and general product information — and I search the web automatically for current news, weather and medicine shortages. How can I help?"
        );
      }
      loadModels();
      window.setTimeout(function () { input.focus(); }, 50);
    }

    function closeDock() {
      dock.classList.remove("is-open");
      dock.setAttribute("aria-hidden", "true");
      toggle.classList.remove("is-active");
      toggle.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-label", "Open the pharmacy assistant");
      toggle.focus();
    }

    toggle.addEventListener("click", function () {
      if (dock.classList.contains("is-open")) {
        closeDock();
      } else {
        openDock();
      }
    });

    if (closeBtn) closeBtn.addEventListener("click", closeDock);

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var text = input.value.trim();
      if (!text || sendBtn.disabled) return;

      input.value = "";
      addMessage("user", text);
      messages.push({ role: "user", content: text });
      var pending = addMessage("assistant", "", true);
      pending.innerHTML =
        '<span class="chat-dots"><span></span><span></span><span></span></span>' +
        '<span class="chat-pending-label">Searching the web…</span>';
      sendBtn.disabled = true;

      /* Web search is always on — the handler bills it to the key per message. */
      var request = { messages: messages.slice(-10), websearch: true };
      if (modelSelect && !modelSelect.hidden && modelSelect.value) {
        request.model = modelSelect.value;
      }

      fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request)
      })
        .then(function (response) {
          return response.json().then(function (payload) {
            if (!response.ok) {
              throw new Error(payload.message || "Assistant returned HTTP " + response.status + ".");
            }
            if (!payload.success || typeof payload.reply !== "string") {
              throw new Error(payload.message || "The assistant returned an unexpected response.");
            }
            return payload;
          });
        })
        .then(function (payload) {
          var answer = payload.reply;
          if (!answer) throw new Error("The assistant returned an empty response.");

          pending.classList.remove("is-pending");
          pending.textContent = "";

          /* Native thinking trace, collapsed behind a toggle. */
          if (payload.thinking) {
            var think = document.createElement("details");
            think.className = "chat-thinking";

            var summary = document.createElement("summary");
            var thinkIcon = document.createElement("i");
            thinkIcon.className = "bi bi-stars";
            summary.appendChild(thinkIcon);
            summary.appendChild(document.createTextNode(" Show my thinking"));

            var thinkBody = document.createElement("div");
            thinkBody.className = "chat-thinking-body";
            thinkBody.textContent = payload.thinking;

            think.appendChild(summary);
            think.appendChild(thinkBody);
            pending.appendChild(think);
          }

          var answerText = document.createElement("div");
          answerText.className = "chat-bubble-text";
          answerText.textContent = answer;
          pending.appendChild(answerText);

          /* Web-search citations as chips. */
          if (Array.isArray(payload.sources) && payload.sources.length) {
            var sources = document.createElement("div");
            sources.className = "chat-sources";

            var sourcesLabel = document.createElement("span");
            sourcesLabel.className = "chat-sources-label";
            var globeIcon = document.createElement("i");
            globeIcon.className = "bi bi-globe";
            sourcesLabel.appendChild(globeIcon);
            sourcesLabel.appendChild(document.createTextNode(" Web sources"));
            sources.appendChild(sourcesLabel);

            payload.sources.forEach(function (source) {
              if (!source || typeof source.url !== "string") return;
              var link = document.createElement("a");
              link.href = source.url;
              link.target = "_blank";
              link.rel = "noopener noreferrer";
              if (source.snippet) link.title = source.snippet;
              var chip = document.createElement("span");
              chip.textContent = source.title || source.url;
              link.appendChild(chip);
              sources.appendChild(link);
            });
            pending.appendChild(sources);
          }

          messages.push({ role: "assistant", content: answer });
          messageList.scrollTop = messageList.scrollHeight;
        })
        .catch(function (error) {
          pending.textContent = "I couldn't connect: " + error.message;
          pending.classList.remove("is-pending");
          pending.classList.add("is-error");
        })
        .finally(function () {
          sendBtn.disabled = false;
          input.focus();
        });
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && dock.classList.contains("is-open")) closeDock();
    });
  })();

  /* ------------------------------------------------------------------------
     15. Nine-shelf carousel — Shop page shelf tour.

     Without JavaScript every slide remains visible and the controls are hidden.
     With JavaScript, only the active slide is shown and autoplay can be paused.
     ------------------------------------------------------------------------ */
  (function shelfCarouselInit() {
    var carousel = document.querySelector("[data-shelf-carousel]");
    if (!carousel) return;

    var slides = Array.prototype.slice.call(carousel.querySelectorAll("[data-shelf-slide]"));
    var dots = Array.prototype.slice.call(carousel.querySelectorAll("[data-shelf-dot]"));
    var viewport = carousel.querySelector("[data-shelf-viewport]");
    var previousButton = carousel.querySelector("[data-shelf-prev]");
    var nextButton = carousel.querySelector("[data-shelf-next]");
    var playButton = carousel.querySelector("[data-shelf-play]");
    var status = carousel.querySelector("[data-shelf-status]");
    if (!slides.length) return;

    var current = 0;
    var timer = null;
    var motionQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    var reducedMotion = motionQuery ? motionQuery.matches : false;
    var playing = !reducedMotion;
    var hoverPaused = false;
    var focusPaused = false;
    var touchStartX = null;

    carousel.classList.add("is-enhanced");

    function updatePlayButton() {
      if (!playButton) return;
      var icon = playButton.querySelector("[data-shelf-play-icon]");
      var label = playButton.querySelector("[data-shelf-play-label]");
      playButton.setAttribute("aria-label", playing ? "Pause slideshow" : "Play slideshow");
      if (icon) icon.className = playing ? "bi bi-pause-fill" : "bi bi-play-fill";
      if (label) label.textContent = playing ? "Pause" : "Play";
    }

    function showSlide(index) {
      current = (index + slides.length) % slides.length;
      slides.forEach(function (slide, slideIndex) {
        var active = slideIndex === current;
        slide.classList.toggle("is-active", active);
        slide.hidden = !active;
        slide.setAttribute("aria-hidden", active ? "false" : "true");
      });
      dots.forEach(function (dot, dotIndex) {
        var active = dotIndex === current;
        dot.classList.toggle("is-active", active);
        if (active) {
          dot.setAttribute("aria-current", "true");
        } else {
          dot.removeAttribute("aria-current");
        }
      });
      if (status) status.textContent = "Shelf " + (current + 1) + " of " + slides.length;
    }

    function stop() {
      if (timer !== null) {
        window.clearInterval(timer);
        timer = null;
      }
    }

    function start() {
      stop();
      if (!playing || document.hidden || hoverPaused || focusPaused || slides.length < 2) return;
      timer = window.setInterval(function () {
        showSlide(current + 1);
      }, 5500);
    }

    function goTo(index) {
      showSlide(index);
      start();
    }

    if (previousButton) previousButton.addEventListener("click", function () { goTo(current - 1); });
    if (nextButton) nextButton.addEventListener("click", function () { goTo(current + 1); });
    dots.forEach(function (dot) {
      dot.addEventListener("click", function () {
        goTo(parseInt(dot.getAttribute("data-shelf-dot"), 10));
      });
    });

    if (playButton) {
      playButton.addEventListener("click", function () {
        playing = !playing;
        /* Let an explicit play request run even while the pointer or button has focus. */
        hoverPaused = false;
        focusPaused = false;
        updatePlayButton();
        if (playing) {
          start();
        } else {
          stop();
        }
      });
    }

    carousel.addEventListener("mouseenter", function () {
      hoverPaused = true;
      stop();
    });
    carousel.addEventListener("mouseleave", function () {
      hoverPaused = false;
      start();
    });
    carousel.addEventListener("focusin", function () {
      focusPaused = true;
      stop();
    });
    carousel.addEventListener("focusout", function (event) {
      if (!carousel.contains(event.relatedTarget)) {
        focusPaused = false;
        start();
      }
    });

    if (viewport) {
      viewport.addEventListener("keydown", function (event) {
        if (event.key === "ArrowLeft") {
          event.preventDefault();
          goTo(current - 1);
        }
        if (event.key === "ArrowRight") {
          event.preventDefault();
          goTo(current + 1);
        }
      });
      viewport.addEventListener("touchstart", function (event) {
        touchStartX = event.changedTouches[0].clientX;
      }, { passive: true });
      viewport.addEventListener("touchend", function (event) {
        if (touchStartX === null) return;
        var distance = event.changedTouches[0].clientX - touchStartX;
        touchStartX = null;
        if (Math.abs(distance) < 45) return;
        goTo(distance < 0 ? current + 1 : current - 1);
      }, { passive: true });
    }

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) {
        stop();
      } else {
        start();
      }
    });

    if (motionQuery) {
      var onMotionChange = function (event) {
        reducedMotion = event.matches;
        if (reducedMotion) {
          playing = false;
          stop();
          updatePlayButton();
        } else {
          start();
        }
      };
      if (motionQuery.addEventListener) {
        motionQuery.addEventListener("change", onMotionChange);
      } else if (motionQuery.addListener) {
        motionQuery.addListener(onMotionChange);
      }
    }

    showSlide(0);
    updatePlayButton();
    start();
  })();

  /* ------------------------------------------------------------------------
     16. Story-style shelf launch — Home + Shop.

     A fixed, full-viewport introduction with segmented progress, narration,
     keyboard/touch navigation and an explicit pause control. It launches once
     per session on pages marked data-story-auto and can always be replayed.
     ------------------------------------------------------------------------ */
  (function storyLaunchInit() {
    var openButtons = Array.prototype.slice.call(document.querySelectorAll("[data-story-open]"));
    if (!openButtons.length) return;

    var SLIDE_DURATION = 7000;
    var STORAGE_KEY = "lfp-shelf-story-seen";
    var slides = [
      {
        image: "assets/images/shelf-tour/shelf-01.webp",
        alt: "Family and baby care shelf with Vifex Forte, VC Flumed syrup, Colcaps syrup, Benylin 4FLU, Panado and natural castor oil",
        kicker: "Shelf 01 · Family & baby care",
        title: "Little ones, everyday comfort.",
        copy: "A first look at the family remedies and gentle care basics lined up in our aisles.",
        products: "Vifex Forte · Benylin 4FLU · Panado · Natural Castor Oil"
      },
      {
        image: "assets/images/shelf-tour/shelf-02.webp",
        alt: "Second copy of the family and baby care shelf",
        kicker: "Shelf 02 · A closer look",
        title: "Familiar favourites, side by side.",
        copy: "Another view of the same family shelf — the everyday essentials are worth a closer look.",
        products: "VC Flumed · Colcaps · Benylin · Natural Castor Oil"
      },
      {
        image: "assets/images/shelf-tour/shelf-03.webp",
        alt: "Cold and cough remedies including PCD, Betapro OIL, Cofsyl, Corilef 5FLU, Benylin 4FLU, Gen-Payne and ADCO DOL",
        kicker: "Shelf 03 · Cold, cough & family remedies",
        title: "Comfort when symptoms strike.",
        copy: "Cough, congestion and cold-relief packs sit alongside other family health essentials.",
        products: "PCD · Cofsyl · Corilef 5FLU · Benylin 4FLU"
      },
      {
        image: "assets/images/shelf-tour/shelf-04.webp",
        alt: "Digestive and muscle care shelf with Recic, Rubragel, Ulcer Gel Max, activated charcoal, loperamide, Fibrogast, oral rehydration salts and Deep Heat",
        kicker: "Shelf 04 · Digestive & muscle care",
        title: "Everyday relief, close at hand.",
        copy: "Digestive remedies, rehydration salts and muscle-care products share this shelf.",
        products: "Recic · Rubragel · Fibrogast · Deep Heat"
      },
      {
        image: "assets/images/shelf-tour/shelf-05.webp",
        alt: "Personal care shelf with Ucerine, Tabard, insect repellents, Sensodyne and the OXY range",
        kicker: "Shelf 05 · Skin, hygiene & personal care",
        title: "Care from head to toe.",
        copy: "Oral care, skin protection, insect repellent and hygiene essentials for daily routines.",
        products: "Sensodyne · OXY · Tabard · Insect repellent"
      },
      {
        image: "assets/images/shelf-tour/shelf-06.webp",
        alt: "Mobility support shelf with Galleon medical stockings, armslings, knee support and Predo adult skin cleanser",
        kicker: "Shelf 06 · Mobility & skin support",
        title: "Support for moving comfortably.",
        copy: "Compression and support products, plus a gentle adult skin cleanser.",
        products: "Galleon stockings · Armsling · Knee support · Predo"
      },
      {
        image: "assets/images/shelf-tour/shelf-07.webp",
        alt: "Joint support shelf with Galleon medical stockings, knee support, ankle support and Deep Heat",
        kicker: "Shelf 07 · Joint & ankle support",
        title: "Extra support for every step.",
        copy: "Knee, ankle and compression supports with muscle-care essentials nearby.",
        products: "Galleon · Knee support · Ankle support · Deep Heat"
      },
      {
        image: "assets/images/shelf-tour/shelf-08.webp",
        alt: "Vitamins and daily wellness shelf with paracetamol, Cal-vitan, Allestop syrup, liquid paraffin, vitamin C, D3 vitamin capsules, Deep Heat and Galleon ankle support",
        kicker: "Shelf 08 · Vitamins & daily wellness",
        title: "Small essentials, daily support.",
        copy: "Vitamins, syrups and familiar wellness basics round out this shelf.",
        products: "Cal-vitan · Vitamin C · D3 2000 IU · Liquid paraffin"
      },
      {
        image: "assets/images/shelf-tour/shelf-09.webp",
        alt: "Digestive health and personal care shelf with Neutra Gel, Grays Milk of Magnesia, Woodward's Gripe Water, Cenvitan, Ferolax, Autrin and Listerine mouthwash",
        kicker: "Shelf 09 · Digestive health & personal care",
        title: "One last look down the aisle.",
        copy: "From digestive health to mouthwash and vitamins, this final shelf brings the tour full circle.",
        products: "Neutra Gel · Cenvitan · Ferolax · Autrin · Listerine"
      }
    ];

    var dialog = document.createElement("dialog");
    dialog.className = "story-dialog";
    dialog.setAttribute("aria-labelledby", "story-title");
    dialog.setAttribute("aria-describedby", "story-narration");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("tabindex", "-1");
    dialog.innerHTML =
      '<div class="story-shell" data-story-shell>' +
        '<div class="story-media">' +
          '<img class="story-backdrop" data-story-backdrop src="" alt="" aria-hidden="true" />' +
          '<img class="story-image" data-story-image src="" alt="" width="900" height="1600" />' +
        '</div>' +
        '<div class="story-shade" aria-hidden="true"></div>' +
        '<div class="story-hud">' +
          '<div class="story-brand-row">' +
            '<div class="story-brand">' +
              '<img src="assets/images/lomagundi/lomagundi-logo.png" alt="" width="38" height="38" />' +
              '<span><strong>Lomagundi &amp; Forestal</strong><small>Shelf stories · Chinhoyi + Harare</small></span>' +
            '</div>' +
            '<button class="story-icon-button" data-story-close type="button" aria-label="Close shelf story"><i class="bi bi-x-lg" aria-hidden="true"></i></button>' +
          '</div>' +
          '<div class="story-progress" data-story-progress role="group" aria-label="Choose a shelf story"></div>' +
        '</div>' +
        '<section class="story-narration" data-story-narration aria-live="off" aria-atomic="true">' +
          '<span class="story-kicker" data-story-kicker></span>' +
          '<h2 id="story-title" data-story-title></h2>' +
          '<p id="story-narration" data-story-copy></p>' +
          '<p class="story-products" data-story-products></p>' +
        '</section>' +
        '<div class="story-controls">' +
          '<span class="story-count" data-story-count></span>' +
          '<div class="story-control-group">' +
            '<button class="story-control" data-story-prev type="button" aria-label="Previous shelf story"><i class="bi bi-chevron-left" aria-hidden="true"></i></button>' +
            '<button class="story-control" data-story-play type="button" aria-label="Pause shelf story"><i class="bi bi-pause-fill" data-story-play-icon aria-hidden="true"></i><span data-story-play-label>Pause</span></button>' +
            '<button class="story-control" data-story-next type="button" aria-label="Next shelf story"><i class="bi bi-chevron-right" data-story-next-icon aria-hidden="true"></i></button>' +
          '</div>' +
        '</div>' +
        '<span class="sr-only" data-story-status role="status" aria-live="polite"></span>' +
      '</div>';
    document.body.appendChild(dialog);

    var shell = dialog.querySelector("[data-story-shell]");
    var image = dialog.querySelector("[data-story-image]");
    var backdrop = dialog.querySelector("[data-story-backdrop]");
    var closeButton = dialog.querySelector("[data-story-close]");
    var progress = dialog.querySelector("[data-story-progress]");
    var narration = dialog.querySelector("[data-story-narration]");
    var kicker = dialog.querySelector("[data-story-kicker]");
    var title = dialog.querySelector("[data-story-title]");
    var copy = dialog.querySelector("[data-story-copy]");
    var products = dialog.querySelector("[data-story-products]");
    var count = dialog.querySelector("[data-story-count]");
    var previousButton = dialog.querySelector("[data-story-prev]");
    var nextButton = dialog.querySelector("[data-story-next]");
    var nextIcon = dialog.querySelector("[data-story-next-icon]");
    var playButton = dialog.querySelector("[data-story-play]");
    var playIcon = dialog.querySelector("[data-story-play-icon]");
    var playLabel = dialog.querySelector("[data-story-play-label]");
    var status = dialog.querySelector("[data-story-status]");
    var motionQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    var segments = [];
    var fills = [];
    var current = 0;
    var elapsed = 0;
    var frame = null;
    var lastFrameTime = null;
    var playing = !(motionQuery && motionQuery.matches);
    var openState = false;
    var returnFocus = null;
    var touchStartX = null;
    var touchStartY = null;
    var suppressClick = false;
    var nativeDialog = typeof dialog.showModal === "function" && typeof dialog.close === "function";

    function pad(number) {
      return number < 10 ? "0" + number : String(number);
    }

    function hasSeen() {
      try {
        return window.sessionStorage.getItem(STORAGE_KEY) === "1";
      } catch (error) {
        return false;
      }
    }

    function rememberSeen() {
      try {
        window.sessionStorage.setItem(STORAGE_KEY, "1");
      } catch (error) {
        /* Storage can be unavailable in private browsing; replay still works. */
      }
    }

    slides.forEach(function (slide, index) {
      var segment = document.createElement("button");
      var fill = document.createElement("span");
      segment.type = "button";
      segment.className = "story-progress-segment";
      segment.setAttribute("aria-label", "Show shelf " + (index + 1) + ": " + slide.title);
      fill.className = "story-progress-fill";
      fill.setAttribute("aria-hidden", "true");
      segment.appendChild(fill);
      segment.addEventListener("click", function () {
        showSlide(index, true);
      });
      progress.appendChild(segment);
      segments.push(segment);
      fills.push(fill);
    });

    function updatePlayButton() {
      playButton.setAttribute("aria-label", playing ? "Pause shelf story" : "Play shelf story");
      playIcon.className = playing ? "bi bi-pause-fill" : "bi bi-play-fill";
      playLabel.textContent = playing ? "Pause" : "Play";
      narration.setAttribute("aria-live", playing ? "off" : "polite");
      dialog.classList.toggle("is-paused", !playing);
    }

    function stopClock() {
      if (frame !== null) {
        window.cancelAnimationFrame(frame);
        frame = null;
      }
      lastFrameTime = null;
    }

    function syncClock() {
      if (!openState || !playing || document.hidden) {
        stopClock();
        return;
      }
      if (frame === null) {
        lastFrameTime = null;
        frame = window.requestAnimationFrame(tick);
      }
    }

    function tick(timestamp) {
      frame = null;
      if (!openState || !playing || document.hidden) {
        lastFrameTime = null;
        return;
      }
      if (lastFrameTime === null) lastFrameTime = timestamp;
      elapsed += Math.max(0, timestamp - lastFrameTime);
      lastFrameTime = timestamp;
      var progressValue = Math.min(elapsed / SLIDE_DURATION, 1);
      fills[current].style.transform = "scaleX(" + progressValue + ")";
      if (progressValue >= 1) {
        advance(1, false);
        return;
      }
      frame = window.requestAnimationFrame(tick);
    }

    function showSlide(index, announce) {
      current = Math.max(0, Math.min(index, slides.length - 1));
      elapsed = 0;
      stopClock();
      var slide = slides[current];
      image.src = slide.image;
      image.alt = slide.alt;
      backdrop.src = slide.image;
      kicker.textContent = slide.kicker;
      title.textContent = slide.title;
      copy.textContent = slide.copy;
      products.textContent = slide.products;
      count.textContent = pad(current + 1) + " / " + pad(slides.length);

      segments.forEach(function (segment, segmentIndex) {
        var active = segmentIndex === current;
        segment.classList.toggle("is-active", active);
        segment.classList.toggle("is-complete", segmentIndex < current);
        if (active) {
          segment.setAttribute("aria-current", "step");
        } else {
          segment.removeAttribute("aria-current");
        }
        fills[segmentIndex].style.transform = segmentIndex < current ? "scaleX(1)" : "scaleX(0)";
      });

      previousButton.disabled = current === 0;
      var lastSlide = current === slides.length - 1;
      nextButton.setAttribute("aria-label", lastSlide ? "Finish shelf story" : "Next shelf story");
      nextIcon.className = lastSlide ? "bi bi-check-lg" : "bi bi-chevron-right";
      if (announce) status.textContent = "Shelf " + (current + 1) + " of " + slides.length + ": " + slide.title;
      updatePlayButton();

      if (current + 1 < slides.length) {
        var preload = new Image();
        preload.src = slides[current + 1].image;
      }
      syncClock();
    }

    function advance(direction, announce) {
      var target = current + direction;
      if (target >= slides.length) {
        closeStory();
        return;
      }
      showSlide(Math.max(0, target), announce);
    }

    function togglePlay() {
      playing = !playing;
      updatePlayButton();
      syncClock();
    }

    function handleClosed() {
      if (!openState) return;
      openState = false;
      stopClock();
      dialog.classList.remove("is-open", "is-paused");
      document.documentElement.classList.remove("story-is-open");
      document.body.classList.remove("story-is-open");
      if (returnFocus && document.contains(returnFocus)) {
        returnFocus.focus();
      }
      returnFocus = null;
    }

    function closeStory() {
      if (!openState) return;
      stopClock();
      if (nativeDialog && dialog.open) {
        dialog.close();
      } else {
        dialog.removeAttribute("open");
        handleClosed();
      }
    }

    function openStory(trigger) {
      if (openState) return;
      rememberSeen();
      returnFocus = trigger || (document.activeElement && document.activeElement !== document.body ? document.activeElement : openButtons[0]);
      playing = !(motionQuery && motionQuery.matches);
      showSlide(0, false);
      if (nativeDialog) {
        dialog.showModal();
      } else {
        dialog.setAttribute("open", "");
      }
      openState = true;
      dialog.classList.add("is-open");
      document.documentElement.classList.add("story-is-open");
      document.body.classList.add("story-is-open");
      closeButton.focus({ preventScroll: true });
      status.textContent = "Shelf story opened. Shelf 1 of " + slides.length + ".";
      syncClock();
    }

    function trapFocus(event) {
      var focusable = Array.prototype.slice.call(
        dialog.querySelectorAll('button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])')
      ).filter(function (element) {
        return element.getClientRects().length > 0;
      });
      if (!focusable.length) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      var first = focusable[0];
      var last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    }

    openButtons.forEach(function (button) {
      button.hidden = false;
      button.addEventListener("click", function () {
        openStory(button);
      });
    });
    closeButton.addEventListener("click", closeStory);
    previousButton.addEventListener("click", function () { advance(-1, true); });
    nextButton.addEventListener("click", function () { advance(1, true); });
    playButton.addEventListener("click", togglePlay);

    dialog.addEventListener("cancel", function (event) {
      event.preventDefault();
      closeStory();
    });
    dialog.addEventListener("close", handleClosed);
    dialog.addEventListener("click", function (event) {
      if (event.target === dialog) closeStory();
    });

    shell.addEventListener("click", function (event) {
      if (suppressClick) {
        suppressClick = false;
        return;
      }
      if (event.target.closest("button, a, input, textarea, select, .story-narration, .story-hud, .story-controls")) return;
      var bounds = shell.getBoundingClientRect();
      advance(event.clientX - bounds.left < bounds.width / 2 ? -1 : 1, true);
    });

    shell.addEventListener("touchstart", function (event) {
      if (event.target.closest("button, a, .story-narration, .story-hud, .story-controls")) {
        touchStartX = null;
        return;
      }
      touchStartX = event.changedTouches[0].clientX;
      touchStartY = event.changedTouches[0].clientY;
    }, { passive: true });

    shell.addEventListener("touchend", function (event) {
      if (touchStartX === null) return;
      var distanceX = event.changedTouches[0].clientX - touchStartX;
      var distanceY = event.changedTouches[0].clientY - touchStartY;
      touchStartX = null;
      touchStartY = null;
      if (Math.abs(distanceX) < 45 || Math.abs(distanceX) < Math.abs(distanceY)) return;
      suppressClick = true;
      advance(distanceX < 0 ? 1 : -1, true);
      window.setTimeout(function () { suppressClick = false; }, 350);
    }, { passive: true });

    document.addEventListener("keydown", function (event) {
      if (!openState) return;
      if (event.key === "Escape") {
        event.preventDefault();
        closeStory();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        advance(1, true);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        advance(-1, true);
      } else if ((event.key === " " || event.key === "Spacebar") && !event.target.closest("button, a, input, textarea, select")) {
        event.preventDefault();
        togglePlay();
      } else if (event.key === "Tab") {
        trapFocus(event);
      }
    });

    document.addEventListener("visibilitychange", syncClock);
    if (motionQuery) {
      var onMotionChange = function (event) {
        if (event.matches) {
          playing = false;
          updatePlayButton();
          syncClock();
        }
      };
      if (motionQuery.addEventListener) {
        motionQuery.addEventListener("change", onMotionChange);
      } else if (motionQuery.addListener) {
        motionQuery.addListener(onMotionChange);
      }
    }

    var autoPending = document.body.hasAttribute("data-story-auto") && !hasSeen();
    function launchAuto() {
      if (!autoPending || openState || hasSeen()) return;
      autoPending = false;
      openStory(null);
    }
    if (autoPending) {
      if (document.readyState === "complete") {
        window.setTimeout(launchAuto, 450);
      } else {
        window.addEventListener("load", function () {
          window.setTimeout(launchAuto, 450);
        }, { once: true });
      }
    }
  })();
})();
