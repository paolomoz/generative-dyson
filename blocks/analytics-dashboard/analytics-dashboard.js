/**
 * Analytics Dashboard Block
 * Displays analytics summary and improvement suggestions
 */

const ANALYTICS_BASE = 'https://generative-dyson-analytics.ffroese.workers.dev';

export default async function decorate(block) {
  block.classList.add('analytics-dashboard');

  // Show loading state
  block.innerHTML = `
    <div class="dashboard-loading">
      <div class="loading-spinner"></div>
      <p>Loading analytics data...</p>
    </div>
  `;

  try {
    // Fetch analytics summary
    const [summaryData, promptsData] = await Promise.all([
      fetchSummary(),
      fetchPrompts(),
    ]);

    // Render dashboard
    block.innerHTML = `
      <div class="dashboard-header">
        <h2>Analytics Dashboard</h2>
        <p class="period">Last ${summaryData.period.days} days (${summaryData.period.startDate} to ${summaryData.period.endDate})</p>
      </div>

      <div class="dashboard-grid">
        ${renderMetricsCards(summaryData)}
        ${renderTrends(summaryData)}
        ${renderTopPages(summaryData)}
        ${renderImprovementPrompts(promptsData)}
      </div>
    `;

    // Initialize interactive features
    initDashboardInteractions(block, summaryData);

  } catch (error) {
    console.error('Failed to load analytics:', error);
    block.innerHTML = `
      <div class="dashboard-error">
        <h3>Unable to load analytics</h3>
        <p>Please try again later.</p>
        <button class="retry-btn">Retry</button>
      </div>
    `;

    block.querySelector('.retry-btn')?.addEventListener('click', () => {
      decorate(block);
    });
  }
}

/**
 * Fetch analytics summary
 */
async function fetchSummary(days = 30) {
  const response = await fetch(`${ANALYTICS_BASE}/api/analytics/summary?days=${days}`);
  if (!response.ok) throw new Error('Failed to fetch summary');
  return response.json();
}

/**
 * Fetch improvement prompts
 */
async function fetchPrompts(limit = 5) {
  const response = await fetch(`${ANALYTICS_BASE}/api/analytics/prompts?limit=${limit}`);
  if (!response.ok) throw new Error('Failed to fetch prompts');
  return response.json();
}

/**
 * Render metrics cards
 */
function renderMetricsCards(data) {
  const { totals, averages } = data;

  const metrics = [
    { label: 'Total Pageviews', value: formatNumber(totals.pageviews), icon: 'eye' },
    { label: 'Unique Sessions', value: formatNumber(totals.uniqueSessions), icon: 'users' },
    { label: 'Conversions', value: formatNumber(totals.conversions), icon: 'check-circle' },
    { label: 'Conversion Rate', value: `${averages.conversionRate.toFixed(1)}%`, icon: 'percent' },
    { label: 'Avg Time on Page', value: formatDuration(averages.timeOnPage), icon: 'clock' },
    { label: 'Avg Scroll Depth', value: `${averages.scrollDepth.toFixed(0)}%`, icon: 'arrow-down' },
  ];

  return `
    <div class="metrics-cards">
      ${metrics.map(m => `
        <div class="metric-card">
          <div class="metric-icon" data-icon="${m.icon}"></div>
          <div class="metric-content">
            <span class="metric-value">${m.value}</span>
            <span class="metric-label">${m.label}</span>
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

/**
 * Render trends
 */
function renderTrends(data) {
  const { trends } = data;

  const trendItems = [
    { label: 'Pageviews', value: trends.pageviewsTrend },
    { label: 'Sessions', value: trends.sessionsTrend },
    { label: 'Conversions', value: trends.conversionTrend },
  ];

  return `
    <div class="trends-section">
      <h3>Trends vs. Previous Period</h3>
      <div class="trend-items">
        ${trendItems.map(t => {
          const isPositive = t.value >= 0;
          const arrow = isPositive ? 'up' : 'down';
          const className = isPositive ? 'positive' : 'negative';
          return `
            <div class="trend-item ${className}">
              <span class="trend-label">${t.label}</span>
              <span class="trend-value">
                <span class="trend-arrow" data-direction="${arrow}"></span>
                ${Math.abs(t.value).toFixed(1)}%
              </span>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

/**
 * Render top pages
 */
function renderTopPages(data) {
  const { topPages } = data;

  if (!topPages || topPages.length === 0) {
    return `
      <div class="top-pages-section">
        <h3>Top Pages</h3>
        <p class="no-data">No page data available yet.</p>
      </div>
    `;
  }

  return `
    <div class="top-pages-section">
      <h3>Top Pages</h3>
      <table class="pages-table">
        <thead>
          <tr>
            <th>Page</th>
            <th>Views</th>
            <th>Clicks</th>
            <th>Conv.</th>
            <th>Scroll</th>
          </tr>
        </thead>
        <tbody>
          ${topPages.slice(0, 10).map(page => `
            <tr>
              <td class="page-slug">
                <a href="/generated/${page.slug}" target="_blank">${truncate(page.slug, 30)}</a>
              </td>
              <td>${formatNumber(page.pageviews)}</td>
              <td>${formatNumber(page.clicks)}</td>
              <td>${formatNumber(page.conversions)}</td>
              <td>${page.avgScrollDepth?.toFixed(0) || 0}%</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

/**
 * Render improvement prompts
 */
function renderImprovementPrompts(data) {
  const { prompts } = data;

  if (!prompts || prompts.length === 0) {
    return `
      <div class="prompts-section">
        <h3>Improvement Suggestions</h3>
        <p class="no-data">No improvement suggestions available yet.</p>
      </div>
    `;
  }

  return `
    <div class="prompts-section">
      <h3>Improvement Suggestions</h3>
      <p class="prompts-intro">AI-generated prompts to improve underperforming pages:</p>
      <ul class="prompts-list">
        ${prompts.map(p => `
          <li class="prompt-item" data-priority="${p.priority}">
            <div class="prompt-header">
              <span class="prompt-page">${truncate(p.slug, 40)}</span>
              <span class="prompt-priority priority-${getPriorityLevel(p.priority)}">
                Priority: ${p.priority}/10
              </span>
            </div>
            <p class="prompt-text">${truncate(p.prompt, 200)}</p>
            <button class="regenerate-btn" data-slug="${p.slug}" data-prompt="${encodeURIComponent(p.prompt)}">
              Regenerate Page
            </button>
          </li>
        `).join('')}
      </ul>
    </div>
  `;
}

/**
 * Initialize dashboard interactions
 */
function initDashboardInteractions(block, summaryData) {
  // Regenerate button handlers
  block.querySelectorAll('.regenerate-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const slug = btn.dataset.slug;
      const prompt = decodeURIComponent(btn.dataset.prompt);

      btn.disabled = true;
      btn.textContent = 'Regenerating...';

      try {
        // Trigger regeneration via the main API
        const response = await fetch('https://generative-dyson-api.ffroese.workers.dev/api/regenerate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ slug, prompt }),
        });

        if (response.ok) {
          btn.textContent = 'Regeneration Started';
          btn.classList.add('success');
        } else {
          throw new Error('Regeneration failed');
        }
      } catch (error) {
        console.error('Regeneration error:', error);
        btn.textContent = 'Failed - Retry';
        btn.disabled = false;
      }
    });
  });

  // Period selector (if added later)
  block.querySelectorAll('.period-select')?.forEach(select => {
    select.addEventListener('change', async () => {
      const days = parseInt(select.value, 10);
      const newData = await fetchSummary(days);
      // Re-render relevant sections
      const metricsCards = block.querySelector('.metrics-cards');
      if (metricsCards) {
        metricsCards.outerHTML = renderMetricsCards(newData);
      }
    });
  });
}

/**
 * Format number with locale
 */
function formatNumber(num) {
  if (num === undefined || num === null) return '0';
  return num.toLocaleString();
}

/**
 * Format duration in seconds to human readable
 */
function formatDuration(seconds) {
  if (!seconds || seconds < 1) return '0s';
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
}

/**
 * Truncate string
 */
function truncate(str, maxLength) {
  if (!str) return '';
  if (str.length <= maxLength) return str;
  return str.slice(0, maxLength - 3) + '...';
}

/**
 * Get priority level class
 */
function getPriorityLevel(priority) {
  if (priority >= 8) return 'high';
  if (priority >= 5) return 'medium';
  return 'low';
}
