/**
 * mobile.js - Gestion des fonctionnalités tactiles pour Soundboard
 * Ce module ajoute le support tactile et les gestes pour mobile
 */

(function() {
  'use strict';

  // ========================================
  // Détection des capacités tactiles
  // ========================================
  
  const isTouchDevice = () => {
    return ('ontouchstart' in window) ||
           (navigator.maxTouchPoints > 0) ||
           (navigator.msMaxTouchPoints > 0);
  };

  const isMobileViewport = () => {
    return window.innerWidth <= 768;
  };

  // ========================================
  // Gestion du glisser-déposer tactile
  // ========================================

  class TouchDragDrop {
    constructor() {
      this.draggedElement = null;
      this.placeholder = null;
      this.startY = 0;
      this.startX = 0;
      this.offsetY = 0;
      this.offsetX = 0;
      this.isDragging = false;
      this.dragThreshold = 10; // Distance avant de considérer comme un drag
      this.longPressDelay = 500; // Millisecondes pour un appui long
      this.longPressTimer = null;

      this.init();
    }

    init() {
      // Attendre que le DOM soit chargé
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => this.setupListeners());
      } else {
        this.setupListeners();
      }
    }

    setupListeners() {
      // Écouter les événements de touch sur les boutons sonores
      document.addEventListener('touchstart', this.handleTouchStart.bind(this), { passive: false });
      document.addEventListener('touchmove', this.handleTouchMove.bind(this), { passive: false });
      document.addEventListener('touchend', this.handleTouchEnd.bind(this), { passive: false });
      document.addEventListener('touchcancel', this.handleTouchCancel.bind(this), { passive: false });
    }

    handleTouchStart(e) {
      if (!isTouchDevice() || !isMobileViewport()) return;

      const soundContainer = e.target.closest('.sound-container');
      if (!soundContainer) return;

      const soundBtn = soundContainer.querySelector('.sound-btn');
      if (!soundBtn) return;

      // Démarrer le timer d'appui long
      this.startLongPress(e, soundContainer);
    }

    handleTouchMove(e) {
      if (!this.isDragging) return;

      e.preventDefault();

      const touch = e.touches[0];
      const deltaY = touch.clientY - this.startY;
      const deltaX = touch.clientX - this.startX;

      // Déplacer l'élément draggé
      if (this.draggedElement) {
        this.draggedElement.style.transform = `translate(${deltaX}px, ${deltaY}px)`;
        this.draggedElement.style.opacity = '0.7';
        this.draggedElement.style.zIndex = '10000';
      }

      // Trouver l'élément sous le doigt
      const elementUnderTouch = document.elementFromPoint(touch.clientX, touch.clientY);
      const targetContainer = elementUnderTouch?.closest('.sound-container');

      // Gérer les cibles de drop
      if (targetContainer && targetContainer !== this.draggedElement) {
        document.querySelectorAll('.sound-container.drop-target').forEach(el => {
          el.classList.remove('drop-target');
        });
        targetContainer.classList.add('drop-target');
      }
    }

    handleTouchEnd(e) {
      if (!this.isDragging) return;

      e.preventDefault();

      const touch = e.changedTouches[0];
      const elementUnderTouch = document.elementFromPoint(touch.clientX, touch.clientY);
      const targetContainer = elementUnderTouch?.closest('.sound-container');

      // Si on a un élément draggé et une cible valide
      if (this.draggedElement && targetContainer && targetContainer !== this.draggedElement) {
        this.performReorder(this.draggedElement, targetContainer);
      }

      this.cleanup();
    }

    handleTouchCancel(e) {
      this.cleanup();
    }

    startLongPress(e, soundContainer) {
      const touch = e.touches[0];
      this.startX = touch.clientX;
      this.startY = touch.clientY;

      // Créer un placeholder
      this.longPressTimer = setTimeout(() => {
        this.isDragging = true;
        this.draggedElement = soundContainer;
        
        // Ajouter des classes CSS
        soundContainer.classList.add('reordering');
        document.body.classList.add('reordering-buttons');

        // Feedback tactile
        if (navigator.vibrate) {
          navigator.vibrate(50);
        }

        // Créer un élément fantôme
        this.createGhostElement(soundContainer, touch);

      }, this.longPressDelay);

      // Annuler si le doigt bouge trop avant le délai
      const checkMovement = (moveEvent) => {
        const moveTouch = moveEvent.touches[0];
        const deltaX = Math.abs(moveTouch.clientX - this.startX);
        const deltaY = Math.abs(moveTouch.clientY - this.startY);

        if (deltaX > this.dragThreshold || deltaY > this.dragThreshold) {
          this.cancelLongPress();
        }
      };

      document.addEventListener('touchmove', checkMovement, { passive: true });
      document.addEventListener('touchend', () => {
        this.cancelLongPress();
        document.removeEventListener('touchmove', checkMovement);
      }, { passive: true });
    }

    cancelLongPress() {
      if (this.longPressTimer) {
        clearTimeout(this.longPressTimer);
        this.longPressTimer = null;
      }
    }

    createGhostElement(element, touch) {
      // Créer une copie visuelle de l'élément
      const ghost = element.cloneNode(true);
      ghost.style.position = 'fixed';
      ghost.style.pointerEvents = 'none';
      ghost.style.opacity = '0.8';
      ghost.style.zIndex = '10001';
      ghost.style.width = element.offsetWidth + 'px';
      ghost.style.height = element.offsetHeight + 'px';
      
      const rect = element.getBoundingClientRect();
      ghost.style.left = rect.left + 'px';
      ghost.style.top = rect.top + 'px';

      document.body.appendChild(ghost);
      this.ghostElement = ghost;

      // Positionner par rapport au doigt
      this.offsetX = touch.clientX - rect.left;
      this.offsetY = touch.clientY - rect.top;
    }

    performReorder(source, target) {
      // Déclencher la réorganisation
      const sourceIndex = Array.from(document.querySelectorAll('.sound-container')).indexOf(source);
      const targetIndex = Array.from(document.querySelectorAll('.sound-container')).indexOf(target);

      if (sourceIndex !== -1 && targetIndex !== -1) {
        // Émettre un événement personnalisé que l'application principale peut écouter
        const event = new CustomEvent('soundReorder', {
          detail: {
            fromIndex: sourceIndex,
            toIndex: targetIndex
          }
        });
        document.dispatchEvent(event);

        // Feedback tactile
        if (navigator.vibrate) {
          navigator.vibrate([50, 30, 50]);
        }
      }
    }

    cleanup() {
      if (this.ghostElement) {
        this.ghostElement.remove();
        this.ghostElement = null;
      }

      if (this.draggedElement) {
        this.draggedElement.classList.remove('reordering');
        this.draggedElement.style.transform = '';
        this.draggedElement.style.opacity = '';
        this.draggedElement.style.zIndex = '';
      }

      document.querySelectorAll('.sound-container.drop-target').forEach(el => {
        el.classList.remove('drop-target');
      });

      document.body.classList.remove('reordering-buttons');

      this.isDragging = false;
      this.draggedElement = null;
    }
  }

  // ========================================
  // Gestes de swipe pour les pages
  // ========================================

  class SwipeGestures {
    constructor() {
      this.startX = 0;
      this.startY = 0;
      this.minSwipeDistance = 50;
      this.maxSwipeTime = 300; // Millisecondes
      this.startTime = 0;

      this.init();
    }

    init() {
      document.addEventListener('touchstart', this.handleTouchStart.bind(this), { passive: true });
      document.addEventListener('touchend', this.handleTouchEnd.bind(this), { passive: true });
    }

    handleTouchStart(e) {
      // Ignorer si on touche un bouton ou un input
      if (e.target.closest('button, input, textarea, select')) return;

      const touch = e.touches[0];
      this.startX = touch.clientX;
      this.startY = touch.clientY;
      this.startTime = Date.now();
    }

    handleTouchEnd(e) {
      const touch = e.changedTouches[0];
      const deltaX = touch.clientX - this.startX;
      const deltaY = touch.clientY - this.startY;
      const deltaTime = Date.now() - this.startTime;

      // Vérifier si c'est un swipe horizontal valide
      if (Math.abs(deltaX) > this.minSwipeDistance && 
          Math.abs(deltaY) < 100 && 
          deltaTime < this.maxSwipeTime) {

        // Ignorer si on est sur un élément interactif
        if (e.target.closest('.fixed-buttons, .app-menu, .dialog-overlay')) return;

        if (deltaX > 0) {
          // Swipe vers la droite - page précédente
          this.swipeRight();
        } else {
          // Swipe vers la gauche - page suivante
          this.swipeLeft();
        }
      }
    }

    swipeLeft() {
      // Page suivante via pageMeta
      const idx = pageMeta.findIndex(p => p.id === currentPage);
      if (idx !== -1 && idx < pageMeta.length - 1) {
        switchPage(pageMeta[idx + 1].id);
        this.provideFeedback();
      }
    }

    swipeRight() {
      // Page précédente via pageMeta
      const idx = pageMeta.findIndex(p => p.id === currentPage);
      if (idx > 0) {
        switchPage(pageMeta[idx - 1].id);
        this.provideFeedback();
      }
    }

    provideFeedback() {
      if (navigator.vibrate) {
        navigator.vibrate(30);
      }
    }
  }

  // ========================================
  // Amélioration des menus déroulants
  // ========================================

  class MobileMenus {
    constructor() {
      this.init();
    }

    init() {
      // Fermer les menus quand on clique ailleurs
      document.addEventListener('touchstart', (e) => {
        if (!e.target.closest('.menu-item') && !e.target.closest('.dropdown-menu')) {
          this.closeAllMenus();
        }
      }, { passive: true });

      // Fermer les menus quand on fait défiler la page
      window.addEventListener('scroll', () => {
        this.closeAllMenus();
      }, { passive: true });

      // Gérer le scroll dans les menus
      const menus = document.querySelectorAll('.dropdown-menu');
      menus.forEach(menu => {
        menu.addEventListener('touchmove', (e) => {
          e.stopPropagation();
        }, { passive: true });
      });
    }

    closeAllMenus() {
      document.querySelectorAll('.dropdown-menu').forEach(menu => {
        menu.style.display = 'none';
      });
    }
  }

  // ========================================
  // Boutons de retour rapide
  // ========================================

  class QuickActions {
    constructor() {
      this.init();
    }

    init() {
      // Ajouter un bouton de retour en haut
      this.createScrollToTopButton();

      // Gérer le double-tap pour mettre en pause
      this.setupDoubleTap();
    }

    createScrollToTopButton() {
      const button = document.createElement('button');
      button.id = 'scrollToTop';
      button.className = 'scroll-to-top';
      button.innerHTML = '↑';
      button.setAttribute('aria-label', 'Retour en haut');
      button.style.cssText = `
        position: fixed;
        bottom: 160px;
        right: 20px;
        width: 50px;
        height: 50px;
        border-radius: 50%;
        background: var(--accent);
        color: white;
        border: none;
        font-size: 24px;
        cursor: pointer;
        z-index: 9997;
        display: none;
        box-shadow: 0 4px 12px rgba(0,0,0,0.3);
        transition: opacity 0.3s;
      `;

      button.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        if (navigator.vibrate) navigator.vibrate(30);
      });

      document.body.appendChild(button);

      // Afficher/masquer selon le scroll
      let scrollTimeout;
      window.addEventListener('scroll', () => {
        if (window.scrollY > 300) {
          button.style.display = 'block';
        } else {
          button.style.display = 'none';
        }

        clearTimeout(scrollTimeout);
        scrollTimeout = setTimeout(() => {
          // Cacher après un délai si on arrête de scroller
          if (window.scrollY < 300) {
            button.style.opacity = '0.7';
          } else {
            button.style.opacity = '1';
          }
        }, 1000);
      }, { passive: true });
    }

    setupDoubleTap() {
      let lastTap = 0;
      let tapTimeout;

      document.addEventListener('touchend', (e) => {
        // Ignorer si on touche un bouton ou un input
        if (e.target.closest('button, input, textarea, select, a')) return;

        const currentTime = new Date().getTime();
        const tapLength = currentTime - lastTap;

        if (tapLength < 300 && tapLength > 0) {
          // Double tap détecté
          clearTimeout(tapTimeout);
          
          // Mettre en pause/lecture si un son est en cours
          const playingBtn = document.querySelector('.sound-btn.playing, .preset-btn.playing');
          if (playingBtn) {
            playingBtn.click();
            if (navigator.vibrate) navigator.vibrate([30, 20, 30]);
          }

          e.preventDefault();
        }

        lastTap = currentTime;
      });
    }
  }

  // ========================================
  // Initialisation
  // ========================================

  function initMobileFeatures() {
    if (!isTouchDevice()) {
      console.log('Mobile: Appareil non tactile, fonctionnalités limitées');
      return;
    }

    console.log('Mobile: Initialisation des fonctionnalités tactiles');

    // Initialiser les modules
    new TouchDragDrop();
    new SwipeGestures();
    new MobileMenus();
    new QuickActions();

    // Ajouter une classe au body pour le CSS
    document.body.classList.add('touch-device');

    if (isMobileViewport()) {
      document.body.classList.add('mobile-viewport');
    }

    // Écouter les changements de taille de fenêtre
    let resizeTimeout;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimeout);
      resizeTimeout = setTimeout(() => {
        if (isMobileViewport()) {
          document.body.classList.add('mobile-viewport');
        } else {
          document.body.classList.remove('mobile-viewport');
        }
      }, 250);
    });
  }

  // Démarrer l'initialisation
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initMobileFeatures);
  } else {
    initMobileFeatures();
  }

})();