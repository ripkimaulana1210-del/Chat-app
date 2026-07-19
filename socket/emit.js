let ioInstance = null;

function init(io) {
  ioInstance = io;
}

function toUser(userId, event, payload) {
  if (!ioInstance) return;
  ioInstance.to("user_" + userId).emit(event, payload);
}

function toConversation(conversationId, event, payload) {
  if (!ioInstance) return;
  ioInstance.to("conversation_" + conversationId).emit(event, payload);
}

function toSocketRoom(room, event, payload) {
  if (!ioInstance) return;
  ioInstance.to(room).emit(event, payload);
}

module.exports = { init, toUser, toConversation, toSocketRoom, getIo: () => ioInstance };
