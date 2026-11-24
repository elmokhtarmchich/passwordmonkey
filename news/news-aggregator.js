/**
 * PasswordMonkey News Aggregator
 * Automatically detects and displays news articles from the /news directory
 * Compatible with GitHub Pages and ready for n8n automation
 */

class NewsAggregator {
    constructor() {
        this.newsContainer = document.getElementById('news-list');
        this.paginationContainer = document.getElementById('pagination');
        this.articlesPerPage = 10;
        this.currentPage = 1;
        this.allArticles = [];
        this.newsDirectory = '/news/';
        this.init();
    }

    async init() {
        try {
            await this.discoverArticles();
            this.renderNews();
            this.setupEventListeners();
        } catch (error) {
            console.error('Error initializing news aggregator:', error);
            this.showError('Unable to load news articles. Please try again later.');
        }
    }

    async discoverArticles() {
        try {
            const response = await fetch(this.newsDirectory + 'news-manifest.json', { cache: 'no-cache' });
            if (!response.ok) throw new Error('Manifest not found');
            const manifest = await response.json();
            const rawArticles = manifest.articles || [];

            // Map manifest fields to aggregator fields
            this.allArticles = rawArticles.map(item => ({
                title: item.title || '',
                date: item.published || item.updated || '',
                url: this.newsDirectory + (item.file || item.slug || ''),
                excerpt: (item.description || '').toString().slice(0, 200),
                filename: item.file || undefined,
                readingTime: item.readTime || '5 min read'
            }));

        } catch (error) {
            console.warn('Manifest not found, using fallback discovery:', error);
            await this.discoverArticlesFallback();
        }

        // Sort newest first
        this.allArticles.sort((a, b) => new Date(b.date) - new Date(a.date));
        this.hideLoadingState();
    }

    async discoverArticlesFallback() {
        const fallbackArticles = [
            {
                filename: '2025-01-15-sample-article.html',
                title: 'New Password Security Threat Discovered',
                date: '2025-01-15',
                excerpt: 'Learn about the latest password security threat and how to protect your accounts.',
                url: '/news/2025-01-15-sample-article.html',
                readingTime: '5 min read'
            }
        ];
        this.allArticles = fallbackArticles;
    }

    renderNews() {
        if (this.allArticles.length === 0) {
            this.showNoArticles();
            return;
        }

        const startIndex = (this.currentPage - 1) * this.articlesPerPage;
        const endIndex = startIndex + this.articlesPerPage;
        const currentArticles = this.allArticles.slice(startIndex, endIndex);

        this.renderArticles(currentArticles);
        this.renderPagination();
        this.updatePageInfo();
        this.hideLoadingState();
    }

    renderArticles(articles) {
        if (!this.newsContainer) return;
        this.newsContainer.innerHTML = '';

        articles.forEach(article => {
            const articleElement = this.createArticleCard(article);
            this.newsContainer.appendChild(articleElement);
        });
    }

    createArticleCard(article) {
        const articleElement = document.createElement('article');
        articleElement.className = 'news-card pm-film-tile bg-white/80 dark:bg-card/80 rounded-2xl border border-neutral-200/90 dark:border-white/10 hover:border-sky-600/40 dark:hover:border-[#42b8ff]/40 p-6 shadow-sm transition-colors duration-200';
        const displayDate = this.formatDate(article.date);

        articleElement.innerHTML = `
            <header class="mb-4">
                <h2 class="text-[17px] sm:text-lg font-bold text-slate-900 dark:text-zinc-100 mb-2">
                    <a href="${article.url}" class="hover:text-sky-700 dark:hover:text-[#42b8ff] transition-colors">
                        ${this.escapeHtml(article.title)}
                    </a>
                </h2>
                <div class="flex flex-wrap items-center text-[13px] text-slate-600 dark:text-zinc-400">
                    <i class="fas fa-calendar-alt mr-2"></i>
                    <time datetime="${article.date}">${displayDate}</time>
                    <span class="mx-2">&bull;</span>
                    <i class="fas fa-clock mr-2"></i>
                    <span>${article.readingTime}</span>
                </div>
            </header>
            <div class="mb-4">
                <p class="text-[15px] text-slate-700 dark:text-zinc-300 leading-relaxed">
                    ${this.escapeHtml(article.excerpt)}
                </p>
            </div>
            <footer class="flex items-center justify-between gap-3">
                <a href="${article.url}" class="inline-flex items-center text-[14px] text-sky-700 hover:text-sky-600 dark:text-[#42b8ff] dark:hover:text-sky-300 font-semibold transition-colors">
                    Read more 
                    <i class="fas fa-arrow-right ml-2 text-xs"></i>
                </a>
                ${article.filename ? `<span class="text-xs text-slate-600 dark:text-zinc-400 truncate max-w-[55%]">${this.escapeHtml(article.filename)}</span>` : ''}
            </footer>
        `;
        return articleElement;
    }

    renderPagination() {
        if (!this.paginationContainer) return;
        const totalPages = Math.ceil(this.allArticles.length / this.articlesPerPage);
        if (totalPages <= 1) {
            this.paginationContainer.innerHTML = '';
            return;
        }

        const btnClass = 'pagination-btn pm-film-tile px-3.5 py-2 text-[13px] font-medium text-slate-700 dark:text-zinc-300 bg-white/80 dark:bg-card/80 border border-neutral-200/90 dark:border-white/10 rounded-xl hover:border-sky-600/50 dark:hover:border-[#42b8ff]/50 transition-colors';
        let paginationHTML = '<div class="flex flex-wrap items-center justify-center gap-2">';
        if (this.currentPage > 1) {
            paginationHTML += `<button class="${btnClass}" data-page="${this.currentPage - 1}">
                                <i class="fas fa-chevron-left mr-1"></i> Previous
                               </button>`;
        }

        const startPage = Math.max(1, this.currentPage - 2);
        const endPage = Math.min(totalPages, this.currentPage + 2);
        for (let i = startPage; i <= endPage; i++) {
            if (i === this.currentPage) {
                paginationHTML += `<span class="px-3.5 py-2 text-[13px] font-semibold bg-sky-500/15 text-sky-700 border border-sky-600/40 dark:bg-[#42b8ff]/15 dark:text-[#42b8ff] dark:border-[#42b8ff]/40 rounded-xl">${i}</span>`;
            } else {
                paginationHTML += `<button class="${btnClass}" data-page="${i}">${i}</button>`;
            }
        }

        if (this.currentPage < totalPages) {
            paginationHTML += `<button class="${btnClass}" data-page="${this.currentPage + 1}">
                                Next <i class="fas fa-chevron-right ml-1"></i>
                               </button>`;
        }

        paginationHTML += '</div>';
        this.paginationContainer.innerHTML = paginationHTML;
    }

    updatePageInfo() {
        const pageInfoElement = document.getElementById('page-info');
        if (!pageInfoElement) return;

        const totalPages = Math.ceil(this.allArticles.length / this.articlesPerPage);
        const startIndex = (this.currentPage - 1) * this.articlesPerPage + 1;
        const endIndex = Math.min(this.currentPage * this.articlesPerPage, this.allArticles.length);

        pageInfoElement.innerHTML = `<p class="text-[13px] text-slate-600 dark:text-zinc-400">
            Showing ${startIndex}-${endIndex} of ${this.allArticles.length} articles
            ${totalPages > 1 ? `(Page ${this.currentPage} of ${totalPages})` : ''}
        </p>`;
    }

    setupEventListeners() {
        if (this.paginationContainer) {
            this.paginationContainer.addEventListener('click', (e) => {
                const btn = e.target.closest('.pagination-btn');
                if (btn) {
                    const page = parseInt(btn.dataset.page);
                    this.goToPage(page);
                }
            });
        }

        const searchInput = document.getElementById('news-search');
        if (searchInput) {
            searchInput.addEventListener('input', (e) => {
                this.filterArticles(e.target.value);
            });
        }
    }

    goToPage(page) {
        this.currentPage = page;
        this.renderNews();
        const newsSection = document.getElementById('news-section');
        if (newsSection) newsSection.scrollIntoView({ behavior: 'smooth' });
    }

    filterArticles(searchTerm) {
        if (!searchTerm.trim()) {
            this.currentPage = 1;
            this.renderNews();
            return;
        }

        const filteredArticles = this.allArticles.filter(article => 
            article.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
            article.excerpt.toLowerCase().includes(searchTerm.toLowerCase())
        );

        this.renderFilteredArticles(filteredArticles);
    }

    renderFilteredArticles(filteredArticles) {
        if (!this.newsContainer) return;
        this.newsContainer.innerHTML = '';

        if (filteredArticles.length === 0) {
            const rawQuery = document.getElementById('news-search')?.value || '';
            this.newsContainer.innerHTML = `
                <div class="col-span-full pm-film-tile bg-white/80 dark:bg-card/80 rounded-2xl border border-neutral-200/90 dark:border-white/10 text-center py-12 px-6">
                    <i class="fas fa-search text-4xl text-slate-500 dark:text-zinc-400 mb-4"></i>
                    <p class="text-[15px] text-slate-700 dark:text-zinc-300">No articles found matching "${this.escapeHtml(rawQuery)}"</p>
                    <button onclick="window.location.reload()" class="mt-4 text-[14px] font-semibold text-sky-700 hover:text-sky-600 dark:text-[#42b8ff] dark:hover:text-sky-300 transition-colors">
                        Clear search
                    </button>
                </div>`;
            this.hideLoadingState();
            return;
        }

        filteredArticles.forEach(article => {
            const articleElement = this.createArticleCard(article);
            this.newsContainer.appendChild(articleElement);
        });

        if (this.paginationContainer) this.paginationContainer.innerHTML = '';
        this.hideLoadingState();
    }

    formatDate(dateString) {
        try {
            const date = new Date(dateString);
            return date.toLocaleDateString('en-US', {
                year: 'numeric',
                month: 'long',
                day: 'numeric'
            });
        } catch {
            return dateString;
        }
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    showNoArticles() {
        if (!this.newsContainer) return;
        this.newsContainer.innerHTML = `<div class="col-span-full pm-film-tile bg-white/80 dark:bg-card/80 rounded-2xl border border-neutral-200/90 dark:border-white/10 text-center py-12 px-6">
            <i class="fas fa-newspaper text-4xl text-slate-500 dark:text-zinc-400 mb-4"></i>
            <p class="text-[15px] text-slate-700 dark:text-zinc-300">No news articles available at the moment.</p>
            <p class="text-slate-600 dark:text-zinc-400 text-[13px] mt-2">Check back soon for updates!</p>
        </div>`;
        this.hideLoadingState();
    }

    showError(message) {
        if (!this.newsContainer) return;
        this.newsContainer.innerHTML = `<div class="col-span-full pm-film-tile bg-white/80 dark:bg-card/80 rounded-2xl border border-neutral-200/90 dark:border-white/10 text-center py-12 px-6">
            <i class="fas fa-exclamation-triangle text-4xl text-red-500 dark:text-red-400 mb-4"></i>
            <p class="text-[15px] text-red-700 dark:text-red-400">${this.escapeHtml(message)}</p>
            <button onclick="window.location.reload()" class="mt-4 text-[14px] font-semibold text-sky-700 hover:text-sky-600 dark:text-[#42b8ff] dark:hover:text-sky-300 transition-colors">
                Try again
            </button>
        </div>`;
        this.hideLoadingState();
    }

    hideLoadingState() {
        const loading = document.getElementById('loading-state');
        if (loading) loading.style.display = 'none';
    }
}

// Initialize aggregator
document.addEventListener('DOMContentLoaded', () => {
    new NewsAggregator();
});

// Export for Node.js compatibility if needed
if (typeof module !== 'undefined' && module.exports) {
    module.exports = NewsAggregator;
}
