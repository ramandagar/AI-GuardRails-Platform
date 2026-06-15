const express = require('express');
const router = express.Router();
const { jwtAuth } = require('../middleware/auth');
const { validateBody, validateParams, idParamSchema } = require('../middleware/validation');
const teamService = require('../services/teamService');
const { z } = require('zod');

const createTeamSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().max(2000).optional(),
});

const addMemberSchema = z.object({
  user_id: z.string().min(1),
  role: z.string().default('member'),
});

const teamIdParamSchema = z.object({
  id: z.string().min(1, 'Team ID is required'),
});

const memberParamSchema = z.object({
  id: z.string().min(1, 'Team ID is required'),
  userId: z.string().min(1, 'User ID is required'),
});

// List teams
router.get(
  '/',
  jwtAuth,
  (req, res, next) => {
    try {
      const data = teamService.listTeams(req.user.userId);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

// Create team
router.post(
  '/',
  jwtAuth,
  validateBody(createTeamSchema),
  (req, res, next) => {
    try {
      const data = teamService.createTeam(req.body, req.user.userId);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

// Get team members
router.get(
  '/:id/members',
  jwtAuth,
  validateParams(teamIdParamSchema),
  (req, res, next) => {
    try {
      const data = teamService.getMembers(req.params.id);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

// Add team member
router.post(
  '/:id/members',
  jwtAuth,
  validateParams(teamIdParamSchema),
  validateBody(addMemberSchema),
  (req, res, next) => {
    try {
      const data = teamService.addMember(req.params.id, req.body.user_id, req.body.role);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

// Remove team member
router.delete(
  '/:id/members/:userId',
  jwtAuth,
  validateParams(memberParamSchema),
  (req, res, next) => {
    try {
      const data = teamService.removeMember(req.params.id, req.params.userId);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
