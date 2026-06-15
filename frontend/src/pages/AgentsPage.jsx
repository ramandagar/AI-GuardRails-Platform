import React from 'react';
import { Routes, Route } from 'react-router-dom';
import AgentList from '../components/agents/AgentList';
import AgentForm from '../components/agents/AgentForm';
import AgentDetail from '../components/agents/AgentDetail';

export default function AgentsPage() {
  return (
    <Routes>
      <Route index element={<AgentList />} />
      <Route path="new" element={<AgentForm />} />
      <Route path=":id" element={<AgentDetail />} />
      <Route path=":id/edit" element={<AgentForm isEdit />} />
    </Routes>
  );
}
