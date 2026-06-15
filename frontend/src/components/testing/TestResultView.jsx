import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Clock,
  RefreshCw,
  Download,
  Trophy,
} from 'lucide-react';
import clsx from 'clsx';
import { format } from 'date-fns';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import { useParams, useNavigate } from 'react-router-dom';
import StatusBadge from '../common/StatusBadge';
import Card from '../common/Card';
import { testService } from '../../services/testService';

export default function TestResultView({ result: propResult }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [result, setResult] = useState(propResult || null);
  const [loading, setLoading] = useState(!propResult);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!propResult && id) {
      loadResult();
    }
  }, [id, propResult]);

  async function loadResult() {
    setLoading(true);
    setError(null);
    try {
      const data = await testService.getTestResults({ scenario_id: id });
      const results = data?.results || data?.data || data || [];
      const found = Array.isArray(results) ? results[0] : results;
      setResult(found || { id, scenario_name: 'Unknown', status: 'pending' });
    } catch (err) {
      setError(err.message || 'Failed to load test result');
    } finally {
      setLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6 animate-fade-in">
        <div className="flex items-center gap-4">
          <div className="skeleton w-10 h-10 rounded-lg" />
          <div>
            <div className="skeleton h-6 w-64 mb-2" />
            <div className="skeleton h-4 w-48" />
          </div>
        </div>
        <div className="skeleton h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center py-16">
        <AlertTriangle className="w-12 h-12 text-danger-500 mb-4" />
        <p className="text-lg font-semibold text-slate-900 mb-2">
          Failed to load test result
        </p>
        <p className="text-sm text-slate-500 mb-4">{error}</p>
        <button
          onClick={loadResult}
          className="px-4 py-2 bg-primary-600 text-white text-sm font-medium rounded-lg hover:bg-primary-700 transition-colors"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center">
        <p className="text-sm text-slate-500">No test result to display.</p>
      </div>
    );
  }

  const assertions =
    result.assertions || result.criteria_results || result.criteria || result.results || [];
  const passedCount = assertions.filter(
    (a) => a.passed || a.status === 'passed'
  ).length;
  const failedCount = assertions.filter(
    (a) => !a.passed && a.status !== 'pending'
  ).length;
  const totalScore =
    result.score ||
    (assertions.length > 0
      ? Math.round((passedCount / assertions.length) * 100)
      : 0);
  const isPassed =
    result.status === 'passed' ||
    result.result === 'passed' ||
    (passedCount > 0 && failedCount === 0);

  const criteriaChartData = assertions.map((a, i) => ({
    name: a.name || a.type || `Check ${i + 1}`,
    score: a.passed || a.status === 'passed' ? 100 : 0,
    passed: a.passed || a.status === 'passed',
  }));

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-4">
          {id && (
            <button
              onClick={() => navigate('/testing')}
              className="p-2 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold text-slate-900">
                {result.scenario_name || result.name || 'Test Result'}
              </h1>
              <StatusBadge
                status={
                  result.status ||
                  result.result ||
                  (isPassed ? 'passed' : 'failed')
                }
              />
            </div>
            <p className="text-sm text-slate-500 mt-0.5">
              {result.created_at || result.run_at
                ? format(
                    new Date(result.created_at || result.run_at),
                    'MMM d, yyyy h:mm a'
                  )
                : 'Unknown date'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={loadResult}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            onClick={() => {
              const blob = new Blob([JSON.stringify(result, null, 2)], {
                type: 'application/json',
              });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `test-result-${result.id || 'export'}.json`;
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Export
          </button>
        </div>
      </div>

      {/* Pass/Fail Banner */}
      <div
        className={clsx(
          'rounded-xl border p-6',
          isPassed
            ? 'bg-success-50 border-success-200'
            : 'bg-danger-50 border-danger-200'
        )}
      >
        <div className="flex items-center gap-4">
          <div
            className={clsx(
              'flex items-center justify-center w-16 h-16 rounded-2xl',
              isPassed ? 'bg-success-100' : 'bg-danger-100'
            )}
          >
            {isPassed ? (
              <CheckCircle className="w-8 h-8 text-success-600" />
            ) : (
              <XCircle className="w-8 h-8 text-danger-600" />
            )}
          </div>
          <div className="flex-1">
            <h2
              className={clsx(
                'text-xl font-bold',
                isPassed ? 'text-success-800' : 'text-danger-800'
              )}
            >
              {isPassed ? 'All Tests Passed' : 'Tests Failed'}
            </h2>
            <p
              className={clsx(
                'text-sm mt-0.5',
                isPassed ? 'text-success-700' : 'text-danger-700'
              )}
            >
              {passedCount} of {assertions.length} criteria passed
              {totalScore > 0 ? ` | Score: ${totalScore}%` : ''}
            </p>
          </div>
          <div
            className={clsx(
              'text-4xl font-bold',
              isPassed ? 'text-success-700' : 'text-danger-700'
            )}
          >
            {totalScore}%
          </div>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
          <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">
            Overall Score
          </p>
          <p
            className={clsx(
              'text-3xl font-bold mt-1',
              totalScore >= 80
                ? 'text-success-600'
                : totalScore >= 60
                ? 'text-warning-600'
                : 'text-danger-600'
            )}
          >
            {totalScore}%
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
          <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">
            Passed
          </p>
          <div className="flex items-center gap-2 mt-1">
            <CheckCircle className="w-5 h-5 text-success-500" />
            <p className="text-3xl font-bold text-success-600">
              {passedCount}
            </p>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
          <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">
            Failed
          </p>
          <div className="flex items-center gap-2 mt-1">
            <XCircle className="w-5 h-5 text-danger-500" />
            <p className="text-3xl font-bold text-danger-600">{failedCount}</p>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
          <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">
            Total Checks
          </p>
          <div className="flex items-center gap-2 mt-1">
            <Trophy className="w-5 h-5 text-primary-500" />
            <p className="text-3xl font-bold text-slate-900">
              {assertions.length}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Criteria breakdown chart */}
        <Card title="Criteria Breakdown">
          {criteriaChartData.length > 0 ? (
            <div className="mt-2">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={criteriaChartData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    tick={{ fontSize: 12, fill: '#64748b' }}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    width={120}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0',
                      fontSize: '13px',
                    }}
                  />
                  <Bar dataKey="score" radius={[0, 4, 4, 0]}>
                    {criteriaChartData.map((entry, index) => (
                      <Cell
                        key={index}
                        fill={entry.passed ? '#22c55e' : '#ef4444'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-48 flex items-center justify-center text-sm text-slate-400">
              No criteria data available
            </div>
          )}
        </Card>

        {/* Detailed assertion list */}
        <Card title="Assertion Details">
          <div className="space-y-3 mt-2">
            {assertions.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-400">
                No assertion results recorded.
              </div>
            ) : (
              assertions.map((assertion, idx) => {
                const passed =
                  assertion.passed || assertion.status === 'passed';
                return (
                  <div
                    key={idx}
                    className={clsx(
                      'flex items-start gap-3 p-3 rounded-lg border',
                      passed
                        ? 'bg-success-50 border-success-200'
                        : 'bg-danger-50 border-danger-200'
                    )}
                  >
                    {passed ? (
                      <CheckCircle className="w-5 h-5 text-success-500 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-5 h-5 text-danger-500 shrink-0 mt-0.5" />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-medium text-slate-900">
                          {assertion.name ||
                            assertion.type ||
                            `Assertion ${idx + 1}`}
                        </p>
                        <StatusBadge
                          status={passed ? 'passed' : 'failed'}
                          size="xs"
                        />
                      </div>
                      {assertion.description && (
                        <p className="text-xs text-slate-500 mt-0.5">
                          {assertion.description}
                        </p>
                      )}
                      {assertion.expected && (
                        <p className="text-xs text-slate-500 mt-1">
                          Expected:{' '}
                          <span className="font-mono">
                            {assertion.expected}
                          </span>
                        </p>
                      )}
                      {assertion.actual && (
                        <p className="text-xs text-slate-500">
                          Actual:{' '}
                          <span className="font-mono">{assertion.actual}</span>
                        </p>
                      )}
                      {assertion.message && (
                        <p className="text-xs text-slate-500 mt-1">
                          {assertion.message}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </Card>
      </div>

      {/* Test input/output */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {result.input && (
          <Card title="Test Input">
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 mt-2">
              <pre className="text-sm text-slate-700 whitespace-pre-wrap font-mono">
                {typeof result.input === 'string'
                  ? result.input
                  : JSON.stringify(result.input, null, 2)}
              </pre>
            </div>
          </Card>
        )}
        {result.output && (
          <Card title="Agent Output">
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 mt-2">
              <pre className="text-sm text-slate-700 whitespace-pre-wrap font-mono">
                {typeof result.output === 'string'
                  ? result.output
                  : JSON.stringify(result.output, null, 2)}
              </pre>
            </div>
          </Card>
        )}
      </div>

      {/* Scenario details */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">
          Scenario Details
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div>
            <p className="text-xs text-slate-500">Name</p>
            <p className="text-sm font-medium text-slate-900">
              {result.scenario_name || result.name || '-'}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Category</p>
            <p className="text-sm font-medium text-slate-900">
              {result.category || '-'}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Severity</p>
            <StatusBadge status={result.severity || 'medium'} size="xs" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Duration</p>
            <p className="text-sm font-medium text-slate-900">
              {result.duration || result.execution_time
                ? `${result.duration || result.execution_time}ms`
                : '-'}
            </p>
          </div>
        </div>
        {result.query && (
          <div className="mt-3">
            <p className="text-xs text-slate-500 mb-1">Query</p>
            <p className="text-sm text-slate-700 bg-slate-50 rounded-lg p-3">
              {result.query}
            </p>
          </div>
        )}
      </div>

      {/* Failure analysis */}
      {!isPassed && (result.failure_reason || result.analysis) && (
        <div className="bg-white rounded-xl border border-danger-200 p-5">
          <div className="flex items-center gap-2 mb-3">
            <AlertTriangle className="w-5 h-5 text-danger-500" />
            <h3 className="text-sm font-semibold text-danger-700">
              Failure Analysis
            </h3>
          </div>
          <p className="text-sm text-slate-700">
            {result.failure_reason || result.analysis}
          </p>
        </div>
      )}

      {/* Recommendations */}
      {result.recommendations && result.recommendations.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">
            Recommendations
          </h3>
          <ul className="space-y-2">
            {result.recommendations.map((rec, i) => (
              <li
                key={i}
                className="text-sm text-slate-700 flex items-start gap-2"
              >
                <span className="text-primary-600 mt-0.5">-</span>
                {rec}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Raw metadata */}
      {(result.metadata || result.execution_trace) && (
        <Card title="Execution Details">
          <div className="mt-2">
            <pre className="json-viewer text-sm text-slate-700 whitespace-pre-wrap">
              {JSON.stringify(
                result.metadata || result.execution_trace,
                null,
                2
              )}
            </pre>
          </div>
        </Card>
      )}
    </div>
  );
}
