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
     15. Eight-shelf carousel — Shop page shelf tour.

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
})();
