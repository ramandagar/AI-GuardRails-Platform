import React from 'react';
import { Routes, Route, useNavigate, useParams } from 'react-router-dom';
import TestDashboard from '../components/testing/TestDashboard';
import ScenarioForm from '../components/testing/ScenarioForm';
import TestResultView from '../components/testing/TestResultView';

function TestDashboardWrapper() {
  const navigate = useNavigate();
  return (
    <TestDashboard
      onCreateScenario={() => navigate('/dashboard/testing/scenarios/new')}
      onViewResult={(scenario) => {
        if (scenario?.id) {
          navigate(`/dashboard/testing/results/${scenario.id}`);
        }
      }}
    />
  );
}

function ScenarioFormWrapper() {
  const { id } = useParams();
  return <ScenarioForm scenarioId={id} />;
}

export default function TestingPage() {
  return (
    <Routes>
      <Route index element={<TestDashboardWrapper />} />
      <Route path="scenarios/new" element={<ScenarioFormWrapper />} />
      <Route path="scenarios/:id/edit" element={<ScenarioFormWrapper />} />
      <Route path="results/:id" element={<TestResultView />} />
    </Routes>
  );
}
