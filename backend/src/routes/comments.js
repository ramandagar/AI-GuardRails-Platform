const express = require('express');
const router = express.Router();
const { jwtAuth } = require('../middleware/auth');
const { validateBody, validateParams, idParamSchema } = require('../middleware/validation');
const commentService = require('../services/commentService');
const { z } = require('zod');

const createCommentSchema = z.object({
  resource_type: z.string().min(1),
  resource_id: z.string().min(1),
  content: z.string().min(1).max(5000),
  parent_id: z.string().optional(),
});

const resourceParamSchema = z.object({
  resourceType: z.string().min(1),
  resourceId: z.string().min(1),
});

// Get comments for a resource
router.get(
  '/:resourceType/:resourceId',
  jwtAuth,
  validateParams(resourceParamSchema),
  (req, res, next) => {
    try {
      const data = commentService.getComments(req.params.resourceType, req.params.resourceId);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

// Add comment
router.post(
  '/',
  jwtAuth,
  validateBody(createCommentSchema),
  (req, res, next) => {
    try {
      const data = commentService.addComment({ ...req.body, user_id: req.user.userId });
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

// Delete comment
router.delete(
  '/:id',
  jwtAuth,
  validateParams(idParamSchema),
  (req, res, next) => {
    try {
      const data = commentService.deleteComment(req.params.id, req.user.userId);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
