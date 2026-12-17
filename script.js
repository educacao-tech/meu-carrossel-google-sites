document.addEventListener('DOMContentLoaded', () => {
    // --- 1. CONFIGURAÇÕES E ESTADO ---
    const CONFIG = {
        remoteBaseUrl: 'https://educacao-tech.github.io/noticias_2025',
        remoteUrl: 'https://educacao-tech.github.io/noticias_2025/news.json',
        localUrl: 'news.json',
        cacheKey: 'sme_carrossel_news_cache_v4',
        maxSlides: 6,
        fetchTimeoutMs: 5000,
        autoplayDelay: 5000
    };

    // Controle de tema e personalização via parâmetros na URL
    // Ex: ?theme=light&category=Matrículas&limit=10&filters=0&autoplay=0
    const urlParams = (() => {
        try {
            return new URLSearchParams(window.location.search);
        } catch (_) {
            return new URLSearchParams();
        }
    })();

    const urlTheme = urlParams.get('theme');
    if (urlTheme === 'light' || urlTheme === 'dark') {
        document.documentElement.setAttribute('data-theme', urlTheme);
    }

    let hasExplicitLimitParam = false;
    const urlLimit = urlParams.get('limit');
    if (urlLimit) {
        if (urlLimit.toLowerCase() === 'all') {
            CONFIG.maxSlides = 0;
            hasExplicitLimitParam = true;
        } else {
            const parsedLimit = parseInt(urlLimit, 10);
            if (!isNaN(parsedLimit) && parsedLimit > 0) {
                CONFIG.maxSlides = parsedLimit;
                hasExplicitLimitParam = true;
            }
        }
    }

    const hideFiltersParam = urlParams.get('filters') === '0' || urlParams.get('filters') === 'false';
    const disableAutoplayParam = urlParams.get('autoplay') === '0' || urlParams.get('autoplay') === 'false';
    const initialCategoryParam = urlParams.get('category') || '';
    const initialNewsIdParam = urlParams.get('news') || '';

    // --- 2. SELETORES GLOBAIS ---
    const carouselContainer = document.querySelector('.carousel-container');
    const carouselTrack = document.querySelector('.carousel-track');
    const spinner = document.querySelector('.spinner');
    const carouselCounter = document.querySelector('.carousel-counter');
    const prevButton = document.querySelector('.carousel-button.prev');
    const nextButton = document.querySelector('.carousel-button.next');
    const carouselDotsContainer = document.querySelector('.carousel-dots');
    const progressBar = document.querySelector('.autoplay-progress-bar');
    const progressCircle = document.querySelector('.progress-ring__bar');
    const liveAnnouncer = document.getElementById('live-announcer');
    const playPauseBtn = document.querySelector('.carousel-play-pause');
    const filtersHeader = document.getElementById('filters-header');
    const categoryFiltersContainer = document.getElementById('category-filters');
    const searchToggleBtn = document.getElementById('search-toggle-btn');
    const searchBarWrapper = document.getElementById('search-bar-wrapper');
    const searchInput = document.getElementById('news-search-input');
    const searchClearBtn = document.getElementById('search-clear-btn');
    const searchResultsStatus = document.getElementById('search-results-status');

    // Modal de Prévia Rápida e Lightbox
    const newsModal = document.getElementById('news-modal');
    const modalContent = newsModal ? newsModal.querySelector('.news-modal-content') : null;
    const modalBody = newsModal ? newsModal.querySelector('.news-modal-body') : null;
    const modalImageWrapper = newsModal ? newsModal.querySelector('.news-modal-image-wrapper') : null;
    const modalImageBg = document.getElementById('modal-image-bg');
    const modalImage = document.getElementById('modal-image');
    const modalGallery = document.getElementById('modal-gallery');
    const modalCategory = document.getElementById('modal-category');
    const modalDate = document.getElementById('modal-date');
    const modalTitle = document.getElementById('modal-title');
    const modalDescription = document.getElementById('modal-description');
    const modalLink = document.getElementById('modal-link');
    const modalCloseBtn = newsModal ? newsModal.querySelector('.news-modal-close') : null;
    const modalPrevBtn = document.getElementById('modal-prev');
    const modalNextBtn = document.getElementById('modal-next');
    const modalCounter = document.getElementById('modal-counter');
    const modalShareBtn = document.getElementById('modal-share');
    const fontDecreaseBtn = document.getElementById('font-decrease-btn');
    const fontIncreaseBtn = document.getElementById('font-increase-btn');

    const imageLightbox = document.getElementById('image-lightbox');
    const lightboxImage = document.getElementById('lightbox-image');

    if (hideFiltersParam && filtersHeader) {
        filtersHeader.style.display = 'none';
    }

    // Estado da aplicação
    let allMasterNews = [];       // Lista completa de notícias consolidadas
    let currentFilteredNews = []; // Notícias após filtro ativo de categoria/busca
    let activeCategory = 'all';   // Categoria selecionada
    let searchQuery = '';         // Termo de busca ativa
    let hasAppliedInitialCategory = false;
    let hasHandledDeepLink = false;
    let isCarouselInView = true;
    let currentModalIndex = -1;
    let slides = [];              // Slides atuais do DOM
    let currentIndex = 0;
    let autoPlayInterval = null;
    let isPausedManually = disableAutoplayParam;
    let lastFocusedElement = null;
    const preloadedImages = new Set();
    let touchStartX = 0;
    let touchEndX = 0;
    const swipeThreshold = 50;

    // Ícones SVG minimalistas (substituem emojis/Unicode para alinhamento consistente)
    const ICONS = {
        play: '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" style="margin-left:1px"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg>',
        pause: '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"></rect><rect x="14" y="4" width="4" height="16" rx="1"></rect></svg>',
        clock: '<svg class="meta-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>',
        star: '<svg class="badge-icon" width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>',
        sparkle: '<svg class="badge-icon" width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8L12 2z"></path></svg>',
        check: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>',
        copy: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>'
    };

    // Respeita preferência do usuário por movimento reduzido (Acessibilidade)
    const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
        isPausedManually = true;
    }

    // --- 3. REGISTRO DE SERVICE WORKER (PWA & OFFLINE) ---
    if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('./sw.js').catch(() => {});
        });
    }

    // --- 4. HELPERS E ANALYTICS ---

    // Telemetria anônima de cliques e engajamento
    const trackEvent = (action, label) => {
        try {
            if (typeof window.gtag === 'function') {
                window.gtag('event', action, { event_label: label });
            }
            const logs = JSON.parse(sessionStorage.getItem('sme_news_analytics') || '[]');
            logs.push({ action, label, time: new Date().toISOString() });
            sessionStorage.setItem('sme_news_analytics', JSON.stringify(logs.slice(-50)));
        } catch (_) {}
    };

    // Comunica altura ao Google Sites para evitar barras de rolagem internas
    const sendHeightToParent = () => {
        try {
            const height = Math.max(
                document.body.scrollHeight,
                document.body.offsetHeight,
                document.documentElement.scrollHeight
            );
            window.parent.postMessage({
                type: 'meu-carrossel-resize',
                source: 'meu-carrossel',
                height: height + 10
            }, '*');
        } catch (_) {}
    };

    if (window.ResizeObserver) {
        new ResizeObserver(() => sendHeightToParent()).observe(document.body);
    }

    // Toast de notificação para "Link copiado!"
    let toastTimeout = null;
    const showToast = (message = '✓ Link copiado com sucesso!') => {
        let toast = document.getElementById('copy-toast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'copy-toast';
            toast.className = 'copy-toast';
            toast.setAttribute('aria-live', 'polite');
            document.body.appendChild(toast);
        }
        toast.textContent = message;
        toast.classList.add('show');
        clearTimeout(toastTimeout);
        toastTimeout = setTimeout(() => {
            toast.classList.remove('show');
        }, 2500);
    };

    // Helper para escapar strings HTML
    const escapeHTML = (str) => {
        if (!str) return "";
        return String(str).replace(/[&<>"']/g, (m) => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;',
            '"': '&quot;', "'": '&#39;'
        })[m]);
    };

    // Link direto da matéria no nosso portal (prioridade ao nosso conteúdo)
    const getPortalArticleUrl = (newsItem) => {
        if (newsItem && newsItem.id) {
            return `${CONFIG.remoteBaseUrl}/?noticia=${encodeURIComponent(newsItem.id)}`;
        }
        return `${CONFIG.remoteBaseUrl}/`;
    };

    // Normaliza URLs de imagem relativas (ex: /uploads/...) ou raw.githubusercontent.com para o GitHub Pages do portal
    const resolveImageUrl = (url) => {
        if (!url || typeof url !== 'string') return '';
        const trimmed = url.trim();
        if (!trimmed) return '';
        const rawUploadsPrefix = 'https://raw.githubusercontent.com/educacao-tech/noticias_2025/main/uploads/';
        if (trimmed.startsWith(rawUploadsPrefix)) {
            return `${CONFIG.remoteBaseUrl}/uploads/${trimmed.slice(rawUploadsPrefix.length)}`;
        }
        if (/^(https?:|data:|blob:|\/\/)/i.test(trimmed)) return trimmed;
        const cleanPath = trimmed.replace(/^\.?\//, '');
        if (cleanPath.startsWith('assets/')) return `./${cleanPath}`;
        return `${CONFIG.remoteBaseUrl}/${cleanPath}`;
    };

    const normalizeNewsItem = (item) => {
        if (!item || typeof item !== 'object') return item;
        const normalized = {
            ...item,
            imageUrl: resolveImageUrl(item.imageUrl)
        };
        if (Array.isArray(item.gallery)) {
            normalized.gallery = item.gallery.map(resolveImageUrl).filter(Boolean);
        }
        return normalized;
    };

    // Pré-carrega silenciosamente a imagem do próximo slide
    const preloadSlideImage = (index) => {
        if (!currentFilteredNews.length) return;
        const nextIdx = (index + 1) % currentFilteredNews.length;
        const nextItem = currentFilteredNews[nextIdx];
        const url = nextItem ? resolveImageUrl(nextItem.imageUrl) : '';
        if (url && !preloadedImages.has(url)) {
            preloadedImages.add(url);
            const img = new Image();
            img.src = url;
        }
    };

    // Classificação inteligente de categoria
    const getCategory = (item) => {
        const text = `${item.title || ''} ${item.description || ''}`.toLowerCase();
        if (text.includes('matrícula') || text.includes('eja') || text.includes('inscrição') || text.includes('vagas')) return 'Matrículas';
        if (text.includes('alimentação') || text.includes('merenda') || text.includes('cozinha') || text.includes('cardápio')) return 'Alimentação';
        if (text.includes('tecnologia') || text.includes('inovação') || text.includes('digital') || text.includes('robótica')) return 'Tecnologia';
        if (text.includes('esporte') || text.includes('gincana') || text.includes('ginástica') || text.includes('clima')) return 'Esporte & Lazer';
        if (text.includes('leitura') || text.includes('livro') || text.includes('alfabetização') || text.includes('saresp') || text.includes('fluência')) return 'Pedagógico';
        if (text.includes('prêmio') || text.includes('reconhecimento') || text.includes('destaque') || text.includes('ouro') || text.includes('ods') || text.includes('mec') || text.includes('fórum')) return 'Destaque';
        return 'Geral';
    };

    // Estimativa do tempo de leitura da matéria
    const estimateReadingTime = (item) => {
        const text = `${item.title || ''} ${item.description || ''}`;
        const words = text.trim().split(/\s+/).length;
        const minutes = Math.max(1, Math.round(words / 45));
        return `${minutes} min de leitura`;
    };

    // Converte data para timestamp numérico garantindo ordenação perfeita
    const getTimeFromItem = (item) => {
        if (!item) return 0;
        if (item.date) {
            const isoMatch = String(item.date).match(/^(\d{4})-(\d{2})-(\d{2})/);
            if (isoMatch) {
                return new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3])).getTime();
            }
            const timestamp = Date.parse(item.date);
            if (!isNaN(timestamp)) return timestamp;
        }
        if (item.displayDate) {
            const brMatch = String(item.displayDate).match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
            if (brMatch) {
                return new Date(Number(brMatch[3]), Number(brMatch[2]) - 1, Number(brMatch[1])).getTime();
            }
            const meses = {
                janeiro: 0, fevereiro: 1, marco: 2, março: 2, abril: 3, maio: 4, junho: 5,
                julho: 6, agosto: 7, setembro: 8, outubro: 9, novembro: 10, dezembro: 11
            };
            const textMatch = String(item.displayDate).toLowerCase().match(/(\d{1,2})\s+de\s+([a-zç]+)\s+de\s+(\d{4})/);
            if (textMatch && meses[textMatch[2]] !== undefined) {
                return new Date(Number(textMatch[3]), meses[textMatch[2]], Number(textMatch[1])).getTime();
            }
        }
        return 0;
    };

    // Identifica se a notícia é recente
    const isRecentNews = (item, index) => {
        if (index === 0) return true;
        const time = getTimeFromItem(item);
        if (!time) return false;
        const diffDays = (Date.now() - time) / (1000 * 60 * 60 * 24);
        return diffDays >= 0 && diffDays <= 30;
    };

    const debounce = (func, delay = 250) => {
        let timeoutId;
        return (...args) => {
            clearTimeout(timeoutId);
            timeoutId = setTimeout(() => func.apply(this, args), delay);
        };
    };

    // Copia texto para a área de transferência com fallback
    const copyLinkToClipboard = (link) => {
        if (!link) return;
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(link).then(() => showToast('✓ Link copiado para a área de transferência!'));
        } else {
            const temp = document.createElement('textarea');
            temp.value = link;
            document.body.appendChild(temp);
            temp.select();
            document.execCommand('copy');
            document.body.removeChild(temp);
            showToast('✓ Link copiado para a área de transferência!');
        }
    };

    // Compartilhamento nativo (Web Share API no celular) com fallback para copiar link
    const shareNewsItem = async (newsItem) => {
        if (!newsItem) return;
        const url = getPortalArticleUrl(newsItem);
        trackEvent('share_native', newsItem.title || url);

        if (navigator.share) {
            try {
                await navigator.share({
                    title: newsItem.title || 'Notícia - SME Batatais',
                    text: newsItem.description || newsItem.title || '',
                    url
                });
                return;
            } catch (err) {
                if (err && err.name === 'AbortError') return;
            }
        }
        copyLinkToClipboard(url);
    };

    // Normaliza texto para comparação de categorias e busca sem acentos
    const normalizeText = (str) => String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

    // Realça o termo buscado (ignorando acentos e maiúsculas) com <mark> de forma segura
    const highlightSearchTerm = (text, query) => {
        const raw = String(text || '');
        if (!query) return escapeHTML(raw);
        const normQuery = normalizeText(query);
        if (!normQuery) return escapeHTML(raw);

        // Mapeia cada caractere normalizado ao índice original
        const normChars = [];
        const indexMap = [];
        for (let i = 0; i < raw.length; i++) {
            const stripped = raw[i].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
            for (let j = 0; j < stripped.length; j++) {
                normChars.push(stripped[j]);
                indexMap.push(i);
            }
        }
        const normFull = normChars.join('');
        let result = '';
        let cursor = 0;
        let matchPos = normFull.indexOf(normQuery, 0);

        while (matchPos !== -1) {
            const origStart = indexMap[matchPos];
            const origEnd = indexMap[matchPos + normQuery.length - 1] + 1;
            if (origStart >= cursor) {
                result += escapeHTML(raw.slice(cursor, origStart));
                result += `<mark class="search-highlight">${escapeHTML(raw.slice(origStart, origEnd))}</mark>`;
                cursor = origEnd;
            }
            matchPos = normFull.indexOf(normQuery, matchPos + normQuery.length);
        }
        result += escapeHTML(raw.slice(cursor));
        return result;
    };

    // Verifica se a notícia está publicada e já atingiu a data agendada (publishAt)
    const isItemVisible = (item, checkInCarousel = false) => {
        if (!item || item.published === false) return false;
        if (checkInCarousel && item.inCarousel === false) return false;
        if (item.publishAt) {
            const scheduledTime = Date.parse(item.publishAt);
            if (!isNaN(scheduledTime) && Date.now() < scheduledTime) {
                return false;
            }
        }
        return true;
    };

    // --- 5. MODAL DE PRÉVIA RÁPIDA E LIGHTBOX ---

    const setModalImage = (imgUrl, altText) => {
        modalImage.src = imgUrl;
        if (altText !== undefined) modalImage.alt = altText;
        if (modalImageBg) {
            modalImageBg.style.backgroundImage = imgUrl ? `url('${imgUrl}')` : 'none';
        }
    };

    const openImageLightbox = (imgUrl, altText) => {
        if (!imageLightbox || !lightboxImage || !imgUrl) return;
        lightboxImage.src = imgUrl;
        lightboxImage.alt = altText || 'Imagem ampliada';
        imageLightbox.removeAttribute('hidden');
        imageLightbox.offsetHeight;
        imageLightbox.classList.add('active');
    };

    const closeImageLightbox = () => {
        if (!imageLightbox || imageLightbox.hasAttribute('hidden')) return;
        imageLightbox.classList.remove('active');
        setTimeout(() => {
            imageLightbox.setAttribute('hidden', '');
        }, 250);
    };

    if (modalImageWrapper) {
        modalImageWrapper.addEventListener('click', () => {
            if (modalImage && modalImage.src) {
                openImageLightbox(modalImage.src, modalImage.alt);
            }
        });
    }

    document.addEventListener('click', (e) => {
        if (e.target.matches('[data-close-lightbox]') || e.target.closest('[data-close-lightbox]')) {
            closeImageLightbox();
        }
    });

    const renderModalContent = (newsItem) => {
        const coverUrl = resolveImageUrl(newsItem.imageUrl);
        setModalImage(coverUrl, newsItem.altText || newsItem.title || 'Imagem da notícia');
        modalCategory.textContent = getCategory(newsItem);

        let formattedDate = newsItem.displayDate || newsItem.date || '';
        modalDate.innerHTML = `${escapeHTML(formattedDate)} <span class="meta-dot" aria-hidden="true">•</span> ${ICONS.clock} ${escapeHTML(estimateReadingTime(newsItem))}`;
        modalTitle.innerHTML = highlightSearchTerm(newsItem.title || '', searchQuery);
        modalDescription.textContent = newsItem.description || '';
        if (newsItem.link && newsItem.link !== '#') {
            modalLink.href = newsItem.link;
            modalLink.dataset.trackLabel = newsItem.title || newsItem.link;
            modalLink.style.display = '';
        } else {
            modalLink.href = '#';
            modalLink.style.display = 'none';
        }

        // Galeria de imagens no modal (quando houver fotos extras)
        if (modalGallery) {
            const extraImages = Array.isArray(newsItem.gallery)
                ? newsItem.gallery.map(resolveImageUrl).filter(Boolean)
                : [];
            const allImages = Array.from(new Set([coverUrl, ...extraImages].filter(Boolean)));

            if (allImages.length > 1) {
                modalGallery.innerHTML = '';
                allImages.forEach((imgUrl, idx) => {
                    const thumbBtn = document.createElement('button');
                    thumbBtn.type = 'button';
                    thumbBtn.className = `modal-gallery-thumb${idx === 0 ? ' active' : ''}`;
                    thumbBtn.setAttribute('aria-label', `Ver imagem ${idx + 1} de ${allImages.length}`);
                    thumbBtn.innerHTML = `<img src="${escapeHTML(imgUrl)}" alt="" loading="lazy">`;
                    thumbBtn.addEventListener('click', () => {
                        setModalImage(imgUrl);
                        modalGallery.querySelectorAll('.modal-gallery-thumb').forEach(b => b.classList.remove('active'));
                        thumbBtn.classList.add('active');
                    });
                    modalGallery.appendChild(thumbBtn);
                });
                modalGallery.removeAttribute('hidden');
            } else {
                modalGallery.innerHTML = '';
                modalGallery.setAttribute('hidden', '');
            }
        }

        const total = currentFilteredNews.length;
        const showNav = total > 1;
        if (modalPrevBtn) modalPrevBtn.style.display = showNav ? '' : 'none';
        if (modalNextBtn) modalNextBtn.style.display = showNav ? '' : 'none';
        if (modalCounter) {
            if (showNav && currentModalIndex >= 0) {
                const cur = String(currentModalIndex + 1).padStart(2, '0');
                const tot = String(total).padStart(2, '0');
                modalCounter.textContent = `${cur} / ${tot}`;
                modalCounter.style.display = '';
            } else {
                modalCounter.style.display = 'none';
            }
        }
    };

    const openPreviewModal = (newsItem, index = -1) => {
        if (!newsModal || !newsItem) return;
        const wasHidden = newsModal.hasAttribute('hidden');
        if (wasHidden) {
            lastFocusedElement = document.activeElement;
        }
        currentModalIndex = index >= 0 ? index : currentFilteredNews.indexOf(newsItem);
        trackEvent('preview_open', newsItem.title);

        renderModalContent(newsItem);

        newsModal.removeAttribute('hidden');
        // Força reflow para transição CSS suave
        newsModal.offsetHeight;
        newsModal.classList.add('active');

        if (wasHidden && modalCloseBtn) {
            modalCloseBtn.focus();
        }

        // Pausa autoplay enquanto lê a prévia
        clearInterval(autoPlayInterval);
    };

    let modalSwitchTimeout = null;
    const navigateModal = (delta) => {
        if (!currentFilteredNews.length) return;
        const total = currentFilteredNews.length;
        const nextIdx = ((currentModalIndex >= 0 ? currentModalIndex : 0) + delta + total) % total;
        currentModalIndex = nextIdx;

        clearTimeout(modalSwitchTimeout);
        if (modalBody) modalBody.classList.add('is-switching');
        if (modalImage) modalImage.classList.add('is-switching');

        modalSwitchTimeout = setTimeout(() => {
            renderModalContent(currentFilteredNews[nextIdx]);
            if (modalContent) modalContent.scrollTop = 0;
            if (modalBody) modalBody.classList.remove('is-switching');
            if (modalImage) modalImage.classList.remove('is-switching');
            moveTo(nextIdx, false);
            clearInterval(autoPlayInterval);
        }, 120);
    };

    if (modalPrevBtn) {
        modalPrevBtn.addEventListener('click', () => navigateModal(-1));
    }
    if (modalNextBtn) {
        modalNextBtn.addEventListener('click', () => navigateModal(1));
    }
    if (modalShareBtn) {
        modalShareBtn.addEventListener('click', () => {
            const item = currentFilteredNews[currentModalIndex];
            if (item) shareNewsItem(item);
        });
    }

    // Ajuste de tamanho da fonte no Modal (A- / A+) com persistência
    const FONT_SCALE_KEY = 'sme_carrossel_font_scale';
    let modalFontScale = 1;
    try {
        const savedScale = parseFloat(localStorage.getItem(FONT_SCALE_KEY));
        if (!isNaN(savedScale) && savedScale >= 0.85 && savedScale <= 1.35) {
            modalFontScale = savedScale;
        }
    } catch (_) {}

    const applyModalFontScale = () => {
        if (newsModal) {
            newsModal.style.setProperty('--modal-font-scale', modalFontScale.toFixed(2));
        }
        if (fontDecreaseBtn) fontDecreaseBtn.disabled = modalFontScale <= 0.86;
        if (fontIncreaseBtn) fontIncreaseBtn.disabled = modalFontScale >= 1.34;
        try {
            localStorage.setItem(FONT_SCALE_KEY, modalFontScale.toFixed(2));
        } catch (_) {}
    };

    applyModalFontScale();
    if (fontDecreaseBtn) {
        fontDecreaseBtn.addEventListener('click', () => {
            modalFontScale = Math.max(0.85, Number((modalFontScale - 0.1).toFixed(2)));
            applyModalFontScale();
        });
    }
    if (fontIncreaseBtn) {
        fontIncreaseBtn.addEventListener('click', () => {
            modalFontScale = Math.min(1.35, Number((modalFontScale + 0.1).toFixed(2)));
            applyModalFontScale();
        });
    }

    // Gesto de arrastar (Swipe) horizontal dentro do Modal de Prévia no celular
    if (modalContent) {
        let modalTouchStartX = 0;
        let modalTouchStartY = 0;

        modalContent.addEventListener('touchstart', (e) => {
            modalTouchStartX = e.changedTouches[0].screenX;
            modalTouchStartY = e.changedTouches[0].screenY;
        }, { passive: true });

        modalContent.addEventListener('touchend', (e) => {
            if (currentFilteredNews.length <= 1) return;
            const diffX = e.changedTouches[0].screenX - modalTouchStartX;
            const diffY = e.changedTouches[0].screenY - modalTouchStartY;
            if (Math.abs(diffX) >= swipeThreshold && Math.abs(diffX) > Math.abs(diffY) * 1.2) {
                navigateModal(diffX < 0 ? 1 : -1);
            }
        }, { passive: true });
    }

    const closePreviewModal = () => {
        if (!newsModal) return;
        newsModal.classList.remove('active');
        setTimeout(() => {
            newsModal.setAttribute('hidden', '');
            currentModalIndex = -1;
            if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
                lastFocusedElement.focus();
            }
            lastFocusedElement = null;
            resetAutoPlay();
        }, 300);
    };

    // Fechar modal ao clicar no botão fechar ou overlay
    document.addEventListener('click', (e) => {
        if (e.target.matches('[data-close-modal]') || e.target.closest('[data-close-modal]')) {
            closePreviewModal();
        }
    });

    // Fechar com tecla ESC, navegar com setas e manter foco dentro do modal (Focus Trap)
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && imageLightbox && !imageLightbox.hasAttribute('hidden')) {
            closeImageLightbox();
            return;
        }

        if (!newsModal || newsModal.hasAttribute('hidden')) return;

        if (e.key === 'Escape') {
            closePreviewModal();
            return;
        }

        if (e.key === 'ArrowRight' && currentFilteredNews.length > 1) {
            e.preventDefault();
            navigateModal(1);
            return;
        }

        if (e.key === 'ArrowLeft' && currentFilteredNews.length > 1) {
            e.preventDefault();
            navigateModal(-1);
            return;
        }

        if (e.key === 'Tab') {
            const focusable = Array.from(newsModal.querySelectorAll(
                'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
            )).filter(el => el.offsetParent !== null);
            if (focusable.length === 0) return;
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            if (e.shiftKey && document.activeElement === first) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault();
                first.focus();
            }
        }
    });

    // --- 6. RENDERIZAÇÃO DOS FILTROS POR CATEGORIA ---

    const renderCategoryFilters = () => {
        if (!categoryFiltersContainer || allMasterNews.length === 0) return;

        // Extrai categorias existentes e conta matérias
        const categoryCounts = { all: allMasterNews.length };
        allMasterNews.forEach(item => {
            const cat = getCategory(item);
            categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
        });

        const categories = Object.keys(categoryCounts).filter(k => k !== 'all');

        // Aplica categoria inicial vinda da URL (?category=Matrículas), se informada
        if (!hasAppliedInitialCategory && initialCategoryParam) {
            const targetNorm = normalizeText(initialCategoryParam);
            const matchedCat = categories.find(c => normalizeText(c) === targetNorm);
            if (matchedCat) {
                activeCategory = matchedCat;
            }
            hasAppliedInitialCategory = true;
        }

        if (hideFiltersParam) return;

        let html = `<button type="button" class="filter-pill ${activeCategory === 'all' ? 'active' : ''}" data-category="all">
            Todas <span aria-hidden="true">(${categoryCounts.all})</span>
        </button>`;

        categories.forEach(cat => {
            html += `<button type="button" class="filter-pill ${activeCategory === cat ? 'active' : ''}" data-category="${escapeHTML(cat)}">
                ${escapeHTML(cat)} <span aria-hidden="true">(${categoryCounts[cat]})</span>
            </button>`;
        });

        categoryFiltersContainer.innerHTML = html;

        // Event listener para as pílulas
        categoryFiltersContainer.querySelectorAll('.filter-pill').forEach(btn => {
            btn.addEventListener('click', () => {
                const cat = btn.dataset.category;
                if (cat === activeCategory) return;
                activeCategory = cat;
                trackEvent('filter_category', cat);

                categoryFiltersContainer.querySelectorAll('.filter-pill').forEach(b => {
                    b.classList.toggle('active', b.dataset.category === cat);
                });

                applyCurrentFilter();
            });
        });
    };

    // --- BUSCA RÁPIDA POR PALAVRA-CHAVE ---
    if (searchToggleBtn && searchBarWrapper && searchInput) {
        searchToggleBtn.addEventListener('click', () => {
            const isHidden = searchBarWrapper.hasAttribute('hidden');
            if (isHidden) {
                searchBarWrapper.removeAttribute('hidden');
                searchToggleBtn.setAttribute('aria-expanded', 'true');
                searchInput.focus();
            } else {
                searchBarWrapper.setAttribute('hidden', '');
                searchToggleBtn.setAttribute('aria-expanded', 'false');
                if (searchQuery) {
                    searchInput.value = '';
                    searchQuery = '';
                    if (searchClearBtn) searchClearBtn.setAttribute('hidden', '');
                    applyCurrentFilter();
                }
            }
            sendHeightToParent();
        });

        const handleSearchInput = debounce(() => {
            searchQuery = normalizeText(searchInput.value);
            if (searchClearBtn) {
                if (searchQuery) searchClearBtn.removeAttribute('hidden');
                else searchClearBtn.setAttribute('hidden', '');
            }
            applyCurrentFilter();
        }, 180);

        searchInput.addEventListener('input', handleSearchInput);
        searchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                searchInput.value = '';
                searchQuery = '';
                if (searchClearBtn) searchClearBtn.setAttribute('hidden', '');
                searchBarWrapper.setAttribute('hidden', '');
                searchToggleBtn.setAttribute('aria-expanded', 'false');
                applyCurrentFilter();
                searchToggleBtn.focus();
            }
        });

        if (searchClearBtn) {
            searchClearBtn.addEventListener('click', () => {
                searchInput.value = '';
                searchQuery = '';
                searchClearBtn.setAttribute('hidden', '');
                applyCurrentFilter();
                searchInput.focus();
            });
        }
    }

    const applyCurrentFilter = () => {
        let list = activeCategory === 'all'
            ? allMasterNews
            : allMasterNews.filter(item => getCategory(item) === activeCategory);

        if (searchQuery) {
            list = list.filter(item => {
                const haystack = normalizeText(`${item.title || ''} ${item.description || ''} ${getCategory(item)}`);
                return haystack.includes(searchQuery);
            });
            currentFilteredNews = list;
            if (searchResultsStatus) {
                const rawTerm = searchInput ? searchInput.value.trim() : searchQuery;
                searchResultsStatus.textContent = list.length === 0
                    ? `Nenhuma notícia encontrada para "${rawTerm}".`
                    : `${list.length} ${list.length === 1 ? 'notícia encontrada' : 'notícias encontradas'} para "${rawTerm}".`;
                searchResultsStatus.removeAttribute('hidden');
            }
        } else {
            if (searchResultsStatus) {
                searchResultsStatus.setAttribute('hidden', '');
                searchResultsStatus.textContent = '';
            }
            if (activeCategory === 'all') {
                currentFilteredNews = list.slice(0, CONFIG.maxSlides || undefined);
            } else {
                currentFilteredNews = hasExplicitLimitParam && CONFIG.maxSlides
                    ? list.slice(0, CONFIG.maxSlides)
                    : list;
            }
        }

        generateCarouselSlides(currentFilteredNews);
        setupInteractiveControls();

        if (carouselTrack) {
            carouselTrack.classList.add('is-filtering');
            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    carouselTrack.classList.remove('is-filtering');
                });
            });
        }
    };

    // Deep linking (?news=ID): abre o carrossel diretamente na notícia solicitada
    const tryApplyDeepLink = () => {
        if (hasHandledDeepLink || !initialNewsIdParam || allMasterNews.length === 0) return;
        const targetId = initialNewsIdParam.trim();
        const foundInAll = allMasterNews.find(item => String(item.id || '') === targetId);
        if (!foundInAll) return;

        hasHandledDeepLink = true;
        let idx = currentFilteredNews.findIndex(item => String(item.id || '') === targetId);
        if (idx === -1) {
            currentFilteredNews = [foundInAll, ...currentFilteredNews];
            generateCarouselSlides(currentFilteredNews);
            setupInteractiveControls();
            idx = 0;
        }
        moveTo(idx, false);
        openPreviewModal(foundInAll, idx);
    };

    // --- 7. RENDERIZAÇÃO DOS SLIDES DO CARROSSEL ---

    const generateCarouselSlides = (newsData) => {
        if (!Array.isArray(newsData)) return;

        if (newsData.length === 0) {
            const isSearchEmpty = Boolean(searchQuery);
            carouselTrack.innerHTML = `
                <div class="carousel-slide">
                    <div class="empty-state-box">
                        <div class="empty-state-icon" aria-hidden="true">
                            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <circle cx="11" cy="11" r="8"></circle>
                                <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                            </svg>
                        </div>
                        <p class="empty-state-title">${isSearchEmpty ? 'Nenhuma notícia encontrada' : 'Nenhuma notícia nesta categoria'}</p>
                        <p class="empty-state-subtitle">${isSearchEmpty ? 'Tente buscar por outra palavra-chave ou limpe o filtro para ver todas as notícias.' : 'Selecione outra categoria acima para explorar mais publicações.'}</p>
                        ${isSearchEmpty ? '<button type="button" id="empty-clear-search-btn" class="retry-btn">Limpar busca</button>' : ''}
                    </div>
                </div>
            `;
            const emptyClearBtn = document.getElementById('empty-clear-search-btn');
            if (emptyClearBtn) {
                emptyClearBtn.addEventListener('click', () => {
                    if (searchInput) searchInput.value = '';
                    searchQuery = '';
                    if (searchClearBtn) searchClearBtn.setAttribute('hidden', '');
                    applyCurrentFilter();
                });
            }
            slides = Array.from(carouselTrack.children);
            if (spinner) spinner.style.display = 'none';
            sendHeightToParent();
            return;
        }

        const dateFormatter = new Intl.DateTimeFormat('pt-BR', {
            day: '2-digit',
            month: 'long',
            year: 'numeric'
        });

        let slidesHTML = '';
        newsData.forEach((newsItem, index) => {
            let formattedDate = newsItem.displayDate;
            if (newsItem.date) {
                const dateObj = new Date(newsItem.date + 'T00:00:00');
                formattedDate = dateFormatter.format(dateObj);
            }

            const slideId = `slide${index + 1}`;
            const slideTitleId = `${slideId}-title`;
            const escapedTitle = escapeHTML(newsItem.title);
            const escapedDescription = escapeHTML(newsItem.description);
            const portalUrl = getPortalArticleUrl(newsItem);
            const escapedLink = encodeURI(portalUrl);
            const imageUrl = resolveImageUrl(newsItem.imageUrl);
            const readMoreText = escapeHTML(newsItem.readMoreText || 'Leia Mais');
            const altText = escapeHTML(newsItem.altText || newsItem.title || 'Imagem da notícia');

            // Badges
            const category = getCategory(newsItem);
            const isRecent = isRecentNews(newsItem, index);
            const featuredBadgeHTML = newsItem.featured ? `<span class="badge badge-featured">${ICONS.star} Destaque</span>` : '';
            const recentBadgeHTML = isRecent ? `<span class="badge badge-recent">${ICONS.sparkle} Recente</span>` : '';
            const categoryBadgeHTML = category ? `<span class="badge badge-category">${escapeHTML(category)}</span>` : '';
            const readTime = estimateReadingTime(newsItem);

            // Ações de Compartilhamento (priorizando o link direto do nosso portal)
            const shareText = encodeURIComponent(`${newsItem.title}\n\nLeia mais em: ${portalUrl}`);
            const whatsappUrl = `https://api.whatsapp.com/send?text=${shareText}`;

            const instagramIconHTML = newsItem.instagramLink
                ? `<a href="${escapeHTML(newsItem.instagramLink)}" target="_blank" rel="noopener noreferrer" class="action-btn instagram-icon" aria-label="Ver no Instagram" onclick="event.stopPropagation()" tabindex="-1" title="Ver no Instagram">
                       <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line></svg>
                   </a>`
                : '';

            const actionsHTML = `
                <div class="slide-actions" onclick="event.stopPropagation()">
                    <a href="${whatsappUrl}" target="_blank" rel="noopener noreferrer" class="action-btn whatsapp-btn" aria-label="Compartilhar notícia no WhatsApp" title="Compartilhar no WhatsApp" tabindex="-1" data-track-action="share_whatsapp" data-track-label="${escapedTitle}">
                        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/>
                        </svg>
                    </a>
                    <button type="button" class="action-btn copy-btn" data-link="${escapedLink}" aria-label="Copiar link da notícia" title="Copiar Link" tabindex="-1">
                        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                        </svg>
                    </button>
                    ${instagramIconHTML}
                </div>
            `;

            slidesHTML += `
                <div class="carousel-slide" role="tabpanel" id="${slideId}" aria-labelledby="${slideTitleId}">
                    <div class="slide-body">
                        <a 
                            href="#noticia-${index + 1}" 
                            class="slide-link" 
                            data-news-idx="${index}"
                            aria-label="Ler notícia: ${escapedTitle}" 
                            tabindex="-1"
                            data-description="${escapedDescription}"
                            data-track-action="read_more_click"
                            data-track-label="${escapedTitle}">
                            <div class="slide-date">${escapeHTML(formattedDate)} <span class="meta-dot" aria-hidden="true">•</span> ${ICONS.clock} ${escapeHTML(readTime)}</div>
                            <div class="slide-image-wrapper">
                                <div class="slide-badges">
                                    ${featuredBadgeHTML}
                                    ${recentBadgeHTML}
                                    ${categoryBadgeHTML}
                                </div>
                                <div class="slide-image-bg" style="background-image: url('${imageUrl}');" aria-hidden="true"></div>
                                <img class="slide-image" 
                                     src="${imageUrl}" 
                                     alt="${altText}" 
                                     loading="${index === 0 ? 'eager' : 'lazy'}"
                                     fetchpriority="${index === 0 ? 'high' : 'auto'}">
                            </div>
                            <div class="slide-content" data-read-more="${readMoreText}"> 
                                <div class="slide-title" id="${slideTitleId}">${highlightSearchTerm(newsItem.title, searchQuery)}</div>
                                <p class="slide-description"></p>
                            </div>
                        </a>
                        ${actionsHTML}
                    </div>
                </div>
            `;
        });

        carouselTrack.innerHTML = slidesHTML;
        slides = Array.from(carouselTrack.children);

        // Enquadramento e tratamento de erro de imagens
        slides.forEach(slide => {
            const img = slide.querySelector('.slide-image');
            const bg = slide.querySelector('.slide-image-bg');
            const wrapper = slide.querySelector('.slide-image-wrapper');
            if (img) {
                const applyAspect = () => {
                    if (img.naturalWidth && img.naturalHeight && wrapper) {
                        wrapper.style.setProperty('--img-aspect', `${img.naturalWidth} / ${img.naturalHeight}`);
                    }
                    img.classList.add('is-loaded');
                };

                if (img.complete && img.naturalWidth > 0) applyAspect();
                else img.addEventListener('load', applyAspect);

                img.addEventListener('error', () => {
                    img.src = 'data:image/svg+xml;charset=UTF-8,%3Csvg%20width%3D%22800%22%20height%3D%22450%22%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%3E%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20fill%3D%22%2323262e%22/%3E%3Ctext%20x%3D%2250%25%22%20y%3D%2250%25%22%20font-family%3D%22sans-serif%22%20font-size%3D%2222%22%20fill%3D%22%23bbb%22%20text-anchor%3D%22middle%22%20dy%3D%22.3em%22%3EImagem%20Indispon%C3%ADvel%3C/text%3E%3C/svg%3E';
                    img.classList.add('is-loaded');
                    if (bg) bg.style.backgroundImage = 'none';
                });
            }
        });

        sendHeightToParent();
    };

    // Gera os pontos de navegação com miniaturas (Thumbnails)
    const generateDots = () => {
        carouselDotsContainer.innerHTML = '';
        const numDots = slides.length;
        for (let i = 0; i < numDots; i++) {
            const dot = document.createElement('button');
            dot.classList.add('dot');
            dot.setAttribute('role', 'tab');
            dot.setAttribute('aria-controls', slides[i].id);
            dot.setAttribute('aria-label', `Ir para a notícia ${i + 1}`);
            dot.setAttribute('tabindex', i === 0 ? '0' : '-1');

            // Thumbnail tooltip para desktop
            const newsItem = currentFilteredNews[i];
            if (newsItem) {
                const thumb = document.createElement('div');
                thumb.className = 'dot-thumb';
                thumb.innerHTML = `
                    <img src="${resolveImageUrl(newsItem.imageUrl)}" alt="" loading="lazy">
                    <span class="dot-thumb-title">${escapeHTML(newsItem.title || '')}</span>
                `;
                dot.appendChild(thumb);
            }

            dot.addEventListener('click', () => {
                moveTo(i);
                resetAutoPlay();
            });
            carouselDotsContainer.appendChild(dot);
        }
    };

    const updateDots = (targetIndex) => {
        const dots = Array.from(carouselDotsContainer.children);
        dots.forEach((dot, index) => {
            dot.classList.toggle('active', index === targetIndex);
            dot.setAttribute('aria-selected', index === targetIndex ? 'true' : 'false');
            dot.setAttribute('aria-current', index === targetIndex ? 'true' : 'false');
            dot.setAttribute('tabindex', index === targetIndex ? '0' : '-1');
        });
    };

    // Contador formatado com dois dígitos: 01 / 06
    const updateCounter = (current, total) => {
        if (carouselCounter) {
            const curPad = String(current + 1).padStart(2, '0');
            const totPad = String(total).padStart(2, '0');
            carouselCounter.innerHTML = `<span class="visually-hidden">Notícia ${current + 1} de ${total}</span><span class="counter-display" aria-hidden="true"><strong>${curPad}</strong> / ${totPad}</span>`;
        }
    };

    const moveTo = (targetIndex, withAnimation = true) => {
        if (slides.length === 0) return;
        const newTransform = -targetIndex * 100;
        carouselTrack.style.transition = withAnimation && !prefersReducedMotion ? 'transform 0.5s ease-in-out' : 'none';
        carouselTrack.style.transform = `translateX(${newTransform}%)`;
        if (!withAnimation) carouselTrack.offsetHeight;

        slides.forEach((slide, index) => {
            const isActive = index === targetIndex;
            const descriptionEl = slide.querySelector('.slide-description');
            if (isActive && descriptionEl) {
                const link = slide.querySelector('.slide-link');
                descriptionEl.innerHTML = link.dataset.description || '';
            }

            const focusableElements = slide.querySelectorAll('a, button, [tabindex]');
            focusableElements.forEach(el => {
                el.setAttribute('tabindex', isActive ? '0' : '-1');
            });

            slide.classList.toggle('is-active', isActive);
            slide.setAttribute('aria-hidden', !isActive);
        });

        currentIndex = targetIndex;
        updateDots(targetIndex);
        updateCounter(targetIndex, slides.length);
        preloadSlideImage(targetIndex);

        if (liveAnnouncer && slides[targetIndex]) {
            const titleEl = slides[targetIndex].querySelector('.slide-title');
            if (titleEl) liveAnnouncer.textContent = `Notícia atual: ${titleEl.textContent}`;
        }
        resetProgressBar();
        sendHeightToParent();
    };

    const resetProgressBar = () => {
        if (!progressBar || prefersReducedMotion) return;

        [progressBar, progressCircle].forEach(el => {
            if (!el) return;
            el.style.transition = 'none';
            if (el === progressBar) {
                el.style.width = '0%';
                el.style.backgroundColor = 'var(--primary-color)';
            } else {
                el.style.strokeDashoffset = '88';
                el.style.stroke = 'white';
            }

            el.offsetHeight;

            if (!isPausedManually) {
                if (el === progressBar) {
                    el.style.transition = 'width 5000ms linear, background-color 1000ms linear 4000ms';
                    el.style.width = '100%';
                    el.style.backgroundColor = '#28a745';
                } else {
                    el.style.transition = 'stroke-dashoffset 5000ms linear, stroke 1000ms linear 4000ms';
                    el.style.strokeDashoffset = '0';
                    el.style.stroke = '#28a745';
                }
            }
        });
    };

    const resetAutoPlay = () => {
        clearInterval(autoPlayInterval);
        const modalOpen = newsModal && !newsModal.hasAttribute('hidden');
        if (!isPausedManually && !prefersReducedMotion && isCarouselInView && !modalOpen && slides.length > 1) {
            autoPlayInterval = setInterval(() => nextButton.click(), CONFIG.autoplayDelay);
            resetProgressBar();
        }
    };

    // --- 8. CARREGAMENTO E MESCLAGEM COM STALE-WHILE-REVALIDATE ---

    const fetchWithTimeout = async (url, timeoutMs) => {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
        try {
            const response = await fetch(url, { signal: controller.signal, cache: 'no-store' });
            clearTimeout(timeoutId);
            if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
            return await response.json();
        } catch (err) {
            clearTimeout(timeoutId);
            throw err;
        }
    };

    const getNewsKey = (item) => {
        if (item.id) return String(item.id);
        if (item.link && item.link !== '#' && item.link.trim() !== '') return item.link.trim();
        return `${item.date || ''}_${(item.title || '').trim().toLowerCase()}`;
    };

    const fetchAndMergeNews = async () => {
        const newsMap = new Map();

        // 1. Notícias locais (fallback / base inicial)
        try {
            const localResponse = await fetch(CONFIG.localUrl, { cache: 'no-store' });
            if (localResponse.ok) {
                const localData = await localResponse.json();
                if (Array.isArray(localData)) {
                    localData.forEach(item => {
                        if (isItemVisible(item, false)) {
                            const normalized = normalizeNewsItem(item);
                            newsMap.set(getNewsKey(normalized), normalized);
                        }
                    });
                }
            }
        } catch (localErr) {
            console.warn("Aviso ao carregar notícias locais:", localErr.message);
        }

        // 2. Notícias remotas (portal noticias_2025 — sempre têm prioridade sobre a cópia local)
        try {
            const remoteData = await fetchWithTimeout(CONFIG.remoteUrl, CONFIG.fetchTimeoutMs);
            if (Array.isArray(remoteData)) {
                remoteData.forEach(item => {
                    if (isItemVisible(item, true)) {
                        const normalized = normalizeNewsItem(item);
                        newsMap.set(getNewsKey(normalized), normalized);
                    }
                });
            }
        } catch (remoteError) {
            console.warn("Aviso: Falha ao carregar fonte remota:", remoteError.message);
        }

        if (newsMap.size === 0) return null;

        // Ordena priorizando notícias em destaque (featured) e depois por data decrescente
        return Array.from(newsMap.values())
            .sort((a, b) => {
                const featDiff = (b.featured ? 1 : 0) - (a.featured ? 1 : 0);
                if (featDiff !== 0) return featDiff;
                return getTimeFromItem(b) - getTimeFromItem(a);
            });
    };

    const setupInteractiveControls = () => {
        if (slides.length <= 1) {
            prevButton.style.display = 'none';
            nextButton.style.display = 'none';
            carouselDotsContainer.style.display = 'none';
            if (slides.length === 1) moveTo(0);
            return;
        }

        prevButton.style.display = '';
        nextButton.style.display = '';
        carouselDotsContainer.style.display = '';

        generateDots();
        prevButton.setAttribute('aria-controls', 'carousel-track');
        nextButton.setAttribute('aria-controls', 'carousel-track');
        carouselContainer.setAttribute('aria-roledescription', 'carrossel');

        if (playPauseBtn) {
            const iconSpan = playPauseBtn.querySelector('.play-pause-icon');
            if (prefersReducedMotion || isPausedManually) {
                playPauseBtn.setAttribute('aria-pressed', 'true');
                playPauseBtn.setAttribute('aria-label', 'Retomar reprodução automática');
                if (iconSpan) iconSpan.innerHTML = ICONS.play;
            } else if (iconSpan) {
                iconSpan.innerHTML = ICONS.pause;
            }

            playPauseBtn.onclick = () => {
                isPausedManually = !isPausedManually;
                playPauseBtn.setAttribute('aria-pressed', isPausedManually);
                playPauseBtn.setAttribute('aria-label', isPausedManually ? 'Retomar reprodução automática' : 'Pausar reprodução automática');
                if (iconSpan) iconSpan.innerHTML = isPausedManually ? ICONS.play : ICONS.pause;

                if (isPausedManually) {
                    clearInterval(autoPlayInterval);
                    if (progressBar) progressBar.style.transition = 'none';
                    if (progressCircle) progressCircle.style.transition = 'none';
                } else {
                    resetAutoPlay();
                }
            };
        }

        moveTo(0);
        resetAutoPlay();
    };

    // --- 9. INICIALIZAÇÃO DA APLICAÇÃO ---

    const loadNewsData = async () => {
        let hasRenderedFromCache = false;

        // 1º: Leitura imediata do Cache (Stale-While-Revalidate)
        try {
            const cachedJSON = localStorage.getItem(CONFIG.cacheKey);
            if (cachedJSON) {
                const cachedData = JSON.parse(cachedJSON);
                const visibleCached = Array.isArray(cachedData)
                    ? cachedData.filter(item => isItemVisible(item, false)).map(normalizeNewsItem)
                    : [];
                if (visibleCached.length > 0) {
                    if (spinner) spinner.style.display = 'none';
                    allMasterNews = visibleCached;
                    renderCategoryFilters();
                    applyCurrentFilter();
                    tryApplyDeepLink();
                    hasRenderedFromCache = true;
                }
            }
        } catch (_) {}

        if (!hasRenderedFromCache) {
            carouselTrack.innerHTML = `
                <div class="carousel-slide">
                    <div class="skeleton-card">
                        <div class="skeleton-header">
                            <div class="skeleton skeleton-pill-sm"></div>
                            <div class="skeleton skeleton-date-sm"></div>
                        </div>
                        <div class="skeleton skeleton-image"></div>
                        <div class="skeleton-body">
                            <div class="skeleton skeleton-text"></div>
                            <div class="skeleton skeleton-text short"></div>
                            <div class="skeleton skeleton-cta"></div>
                        </div>
                    </div>
                </div>
            `;
        }

        // 2º: Busca em segundo plano na rede
        try {
            const freshData = await fetchAndMergeNews();
            if (freshData && freshData.length > 0) {
                const currentCache = localStorage.getItem(CONFIG.cacheKey);
                const freshJSON = JSON.stringify(freshData);

                if (!hasRenderedFromCache || currentCache !== freshJSON) {
                    localStorage.setItem(CONFIG.cacheKey, freshJSON);
                    if (spinner) spinner.style.display = 'none';
                    allMasterNews = freshData;
                    renderCategoryFilters();
                    applyCurrentFilter();
                    tryApplyDeepLink();
                }
            } else if (!hasRenderedFromCache) {
                throw new Error("Nenhum dado retornado");
            }
        } catch (err) {
            console.error("Erro ao carregar notícias atualizadas:", err);
            if (!hasRenderedFromCache) {
                if (spinner) spinner.style.display = 'none';
                carouselTrack.innerHTML = `
                    <div class="carousel-slide">
                        <div class="error-retry-box">
                            <p style="margin: 0; font-weight: 600;">Não foi possível carregar as notícias no momento.</p>
                            <button type="button" id="retry-load-btn" class="retry-btn">Tentar novamente</button>
                        </div>
                    </div>
                `;
                const retryBtn = document.getElementById('retry-load-btn');
                if (retryBtn) {
                    retryBtn.addEventListener('click', () => loadNewsData());
                }
                sendHeightToParent();
            }
        }
    };

    const init = async () => {
        await loadNewsData();

        // Navegação por botões
        prevButton.addEventListener('click', () => {
            const newIndex = currentIndex > 0 ? currentIndex - 1 : slides.length - 1;
            moveTo(newIndex);
            resetAutoPlay();
        });

        nextButton.addEventListener('click', () => {
            const newIndex = currentIndex < slides.length - 1 ? currentIndex + 1 : 0;
            moveTo(newIndex);
            resetAutoPlay();
        });

        window.addEventListener('resize', debounce(() => {
            moveTo(currentIndex, false);
            sendHeightToParent();
        }));

        // Teclado no carrossel (Setas + Espaço para Play/Pause)
        carouselContainer.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                e.preventDefault();
                const nextIndex = e.key === 'ArrowRight' 
                    ? (currentIndex + 1) % slides.length 
                    : (currentIndex - 1 + slides.length) % slides.length;
                moveTo(nextIndex);
                resetAutoPlay();
            } else if ((e.key === ' ' || e.code === 'Space') && e.target === carouselContainer && playPauseBtn) {
                e.preventDefault();
                playPauseBtn.click();
            }
        });

        // Atalho global '/' para abrir e focar a busca rápida
        document.addEventListener('keydown', (e) => {
            if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
            const tag = (document.activeElement && document.activeElement.tagName) || '';
            if (tag === 'INPUT' || tag === 'TEXTAREA' || (newsModal && !newsModal.hasAttribute('hidden'))) return;
            if (searchBarWrapper && searchInput && !hideFiltersParam) {
                e.preventDefault();
                searchBarWrapper.removeAttribute('hidden');
                if (searchToggleBtn) searchToggleBtn.setAttribute('aria-expanded', 'true');
                searchInput.focus();
                sendHeightToParent();
            }
        });

        // Pausa automática quando o carrossel sai da área visível da tela
        if ('IntersectionObserver' in window && carouselContainer) {
            const observer = new IntersectionObserver((entries) => {
                entries.forEach((entry) => {
                    isCarouselInView = entry.isIntersecting;
                    if (isCarouselInView) {
                        resetAutoPlay();
                    } else {
                        clearInterval(autoPlayInterval);
                    }
                });
            }, { threshold: 0.25 });
            observer.observe(carouselContainer);
        }

        // Swipe
        carouselTrack.addEventListener('touchstart', (e) => {
            touchStartX = e.changedTouches[0].screenX;
        }, { passive: true });

        carouselTrack.addEventListener('touchend', (e) => {
            touchEndX = e.changedTouches[0].screenX;
            const diff = touchEndX - touchStartX;
            if (Math.abs(diff) >= swipeThreshold) {
                if (diff < 0) nextButton.click();
                else prevButton.click();
            }
        });

        // Pausa no hover e foco
        carouselContainer.addEventListener('mouseenter', () => clearInterval(autoPlayInterval));
        carouselContainer.addEventListener('mouseleave', () => resetAutoPlay());
        carouselContainer.addEventListener('focusin', () => clearInterval(autoPlayInterval));
        carouselContainer.addEventListener('focusout', () => resetAutoPlay());

        document.addEventListener('visibilitychange', () => {
            if (document.hidden) clearInterval(autoPlayInterval);
            else resetAutoPlay();
        });

        // Event delegation para Telemetria, Copiar Link e Prévia Rápida
        document.addEventListener('click', (e) => {
            // Telemetria via atributos data-track-action / data-track-label
            const trackedEl = e.target.closest('[data-track-action]');
            if (trackedEl) {
                trackEvent(trackedEl.dataset.trackAction, trackedEl.dataset.trackLabel || '');
            }

            // Copiar link (com micro-feedback ✓ verde no próprio botão)
            const copyBtn = e.target.closest('.copy-btn');
            if (copyBtn) {
                e.preventDefault();
                e.stopPropagation();
                const link = copyBtn.dataset.link;
                if (link) {
                    trackEvent('copy_link', link);
                    copyLinkToClipboard(link);
                    copyBtn.classList.add('is-copied');
                    copyBtn.innerHTML = ICONS.check;
                    clearTimeout(copyBtn._copyTimer);
                    copyBtn._copyTimer = setTimeout(() => {
                        copyBtn.classList.remove('is-copied');
                        copyBtn.innerHTML = ICONS.copy;
                    }, 2000);
                }
                return;
            }

            // Prévia rápida (clique no card/Leia Mais ou no botão de prévia mantém o usuário no nosso site)
            const previewTrigger = e.target.closest('.preview-btn, .slide-link');
            if (previewTrigger) {
                e.preventDefault();
                e.stopPropagation();
                const idx = parseInt(previewTrigger.dataset.newsIdx, 10);
                const newsItem = currentFilteredNews[idx];
                if (newsItem) {
                    openPreviewModal(newsItem, idx);
                }
            }
        });
    };

    init();
});
