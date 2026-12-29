const JobMath = (() => {
  function totalCosts(costs, jobId) {
    return costs.reduce((total, cost) => total + (cost.jobId === jobId ? Number(cost.amount) || 0 : 0), 0);
  }

  function remainingBudget(job, costs) {
    return Number(job.budget || 0) - costs;
  }

  function estimatedProfit(job, costs) {
    return Number(job.price || 0) - costs;
  }

  function profitPercent(job, costs) {
    const price = Number(job.price || 0);
    return price > 0 ? estimatedProfit(job, costs) / price * 100 : null;
  }

  return Object.freeze({ totalCosts, remainingBudget, estimatedProfit, profitPercent });
})();

if (typeof module !== 'undefined' && module.exports) module.exports = JobMath;
if (typeof globalThis !== 'undefined') globalThis.JobMath = JobMath;
