import api from './api';
export default {
  fork: (sessionId, stepNumber, branchName) => api.post('/branches/fork', { session_id: sessionId, step_number: stepNumber, branch_name: branchName }),
  getForSession: (sessionId) => api.get('/branches/' + sessionId),
};
