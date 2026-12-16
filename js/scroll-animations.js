/**
 * Fameads — GSAP ScrollTrigger scroll animations
 * Drives the site-wide `.reveal` elements when GSAP is available; main.js
 * falls back to its IntersectionObserver reveal when it is not.
 */
(function () {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hasGsap = !!(window.gsap && window.ScrollTrigger);
  const root = document.documentElement;

  const releasePreload = () => root.classList.remove('fa-preload');

  if (!hasGsap || reduceMotion) {
    releasePreload();
    window.FameadsScroll = { enabled: false };
    return;
  }

  gsap.registerPlugin(ScrollTrigger);

  const EASE = 'power3.out';
  const DURATION = 1.35;
  /* clamp() keeps triggers near the page end (e.g. footer) reachable */
  const START = 'clamp(top 86%)';
  const SKIP_ANCESTORS = '.navbar, .consultation-modal, .wa-widget, .back-to-top';
  const CARD_SELECTOR =
    '.service-card, .blog-card, .process-step, .chronicle-pillar, .team-member-card, .footer-col, .blog-grid > *';
  const MEDIA_SELECTOR =
    '.about-content-image, .chronicle-media, .bento-item, .portfolio-grid > *';
  const CURTAIN_SELECTOR = '.media-curtain';
  const isMobile = window.matchMedia('(max-width: 768px)').matches;
  const DIST = isMobile ? 0.6 : 1;

  /* Elements already on screen at load play in sequence instead of waiting for scroll */
  let introIndex = 0;
  const nextIntroDelay = () => 0.35 + Math.min(introIndex++, 8) * 0.12;

  /* Perspective and origin must stay fixed for the whole tween: animating perspective toward "none"
     exaggerates the trapezium mid-tween and then snaps it flat */
  const constantsFor = (el) =>
    el.matches(CARD_SELECTOR) ? { transformPerspective: 900, transformOrigin: '50% 100%' } : {};

  const offsetsFor = (el) => {
    const cl = el.classList;
    if (el.matches(CARD_SELECTOR)) {
      return { y: 90 * DIST, scale: 0.92, rotationX: isMobile ? 0 : 14 };
    }
    if (cl.contains('reveal-left')) return { x: -110 * DIST, rotation: -1.5 };
    if (cl.contains('reveal-right')) return { x: 110 * DIST, rotation: 1.5 };
    if (cl.contains('reveal-down')) return { y: -60 * DIST };
    if (cl.contains('reveal-zoom')) return { scale: 0.86, y: 40 * DIST };
    if (cl.contains('reveal-fade')) return { y: 24 * DIST };
    return { y: 80 * DIST };
  };

  const delayFor = (el) => {
    const match = el.className.match(/reveal-delay-(\d)/);
    return match ? Number(match[1]) * 0.1 : 0;
  };

  const isInViewport = (el) => {
    const rect = el.getBoundingClientRect();
    return rect.top < window.innerHeight * 0.9 && rect.bottom > 0;
  };

  /* Inline transition:none keeps CSS transitions from fighting the tween;
     clearProps hands the element back to its stylesheet (incl. hover rules). */
  const freeze = (el) => gsap.set(el, { transition: 'none' });

  function buildTimeline(el, inView, staggerDelay) {
    const tl = gsap.timeline({
      paused: true,
      defaults: { ease: EASE, duration: DURATION },
      onStart: () => freeze(el),
    });

    const isCurtain = el.matches(CURTAIN_SELECTOR);
    if (isCurtain) {
      /* Curtain wipe from the bottom edge while the image rises and settles behind it */
      tl.fromTo(el, { clipPath: 'inset(100% 0% 0% 0%)' }, {
        clipPath: 'inset(0% 0% 0% 0%)',
        duration: 1.3,
        ease: 'power4.inOut',
        clearProps: 'clipPath,transition',
      }, 0);
      const img = el.querySelector('img');
      if (img) {
        /* The img has its own CSS transform transition (hover zoom); disable it during the tween */
        tl.fromTo(img, { yPercent: 10, scale: 1.3, transition: 'none' }, {
          yPercent: 0,
          scale: 1,
          transition: 'none',
          duration: 1.7,
          ease: 'power3.out',
          clearProps: 'transform,transition',
        }, 0);
      }
    } else {
      const constants = constantsFor(el);
      tl.fromTo(el, { opacity: 0, ...offsetsFor(el), ...constants }, {
        opacity: 1,
        x: 0,
        y: 0,
        rotation: 0,
        rotationX: 0,
        scale: 1,
        ...constants,
        clearProps: 'opacity,transform,transformOrigin,transition',
      });
    }

    if (el.matches('.section-header')) {
      const parts = Array.from(el.children).filter((c) => !c.classList.contains('divider'));
      if (parts.length) {
        tl.from(parts, {
          opacity: 0,
          y: 46 * DIST,
          filter: 'blur(8px)',
          stagger: 0.12,
          clearProps: 'opacity,transform,filter',
        }, 0.1);
      }
      const divider = el.querySelector('.divider');
      if (divider) {
        tl.from(divider, {
          scaleX: 0,
          transformOrigin: '50% 50%',
          duration: 1,
          ease: 'power4.inOut',
          clearProps: 'transform,transformOrigin',
        }, 0.35);
      }
    }

    if (!isCurtain && el.matches(MEDIA_SELECTOR)) {
      tl.from(el, {
        clipPath: 'inset(18% 10% 18% 10%)',
        duration: 1.4,
        ease: 'power4.out',
        clearProps: 'clipPath',
      }, 0);
      const img = el.querySelector('img');
      if (img) {
        tl.from(img, {
          scale: 1.3,
          duration: 1.6,
          ease: 'power3.out',
          clearProps: 'transform',
        }, 0);
      }
    }

    if (inView) {
      gsap.delayedCall(nextIntroDelay(), () => tl.play());
      return;
    }

    let pending = null;
    ScrollTrigger.create({
      /* footer-bottom sits at the page end, so its own offset start can be unreachable */
      trigger: (el.matches('.footer-bottom') && el.closest('footer')) || el,
      start: START,
      onEnter: () => {
        freeze(el);
        /* Read at entry time: row-staggered delay classes are updated when the column count changes */
        const delay = staggerDelay !== undefined ? staggerDelay : delayFor(el);
        pending = gsap.delayedCall(delay, () => tl.play());
      },
      onLeaveBack: () => {
        if (pending) pending.kill();
        freeze(el);
        tl.reverse();
      },
    });
  }

  function reveal(elements) {
    releasePreload();
    elements.forEach((el) => {
      const inView = isInViewport(el);
      freeze(el);
      el.classList.add('is-visible');
      buildTimeline(el, inView);
    });
  }

  function animateHeroes() {
    releasePreload();

    const heroContent = document.querySelector('.hero-content');
    if (heroContent) {
      gsap.from(heroContent.children, {
        opacity: 0,
        y: 70 * DIST,
        scale: 0.96,
        filter: 'blur(12px)',
        duration: 1.4,
        ease: EASE,
        stagger: 0.18,
        delay: 0.15,
        clearProps: 'opacity,transform,filter',
      });

      gsap.to(heroContent, {
        yPercent: -35,
        opacity: 0.15,
        ease: 'none',
        scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true },
      });
    }

    const heroVideo = document.querySelector('.hero-video-wrap video');
    if (heroVideo) {
      gsap.fromTo(
        heroVideo,
        { scale: 1.08, yPercent: 0 },
        {
          scale: 1.18,
          yPercent: 7,
          ease: 'none',
          scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true },
        }
      );
    }

    const pageHeroItems = gsap.utils.toArray('.page-hero:not(.page-hero--contact) .container > *');
    if (pageHeroItems.length) {
      gsap.from(pageHeroItems, {
        opacity: 0,
        y: 46 * DIST,
        filter: 'blur(10px)',
        duration: 1.3,
        ease: EASE,
        stagger: 0.15,
        delay: 0.15,
        clearProps: 'opacity,transform,filter',
      });
    }
  }

  function animateExtras() {
    const extras = gsap.utils.toArray('.team-member-card, .footer-bottom').filter(
      (el) => !el.closest(SKIP_ANCESTORS) && !el.closest('.reveal')
    );
    extras.forEach((el, index) => {
      const delay = el.matches('.team-member-card') ? (index % 5) * 0.14 : 0.45;
      buildTimeline(el, isInViewport(el), delay);
    });
  }

  window.FameadsScroll = { enabled: true, reveal };

  document.addEventListener('DOMContentLoaded', () => {
    animateHeroes();
    animateExtras();
  });

  window.addEventListener('load', () => ScrollTrigger.refresh());

  /* Late-loading images/fonts shift trigger positions; re-measure when the page height changes */
  if ('ResizeObserver' in window) {
    let refreshTimer = null;
    let lastHeight = 0;
    new ResizeObserver(() => {
      const height = document.body.scrollHeight;
      if (height === lastHeight) return;
      lastHeight = height;
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => ScrollTrigger.refresh(), 200);
    }).observe(document.body);
  }
})();
