const API_URL = import.meta.env.VITE_API_URL ?? "";
const TOKEN_KEY = "access_token";

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token) =>
  token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY);

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// The backend returns `detail` as a string (e.g. duplicate email, bad login)
// or as a list of validation errors (e.g. invalid email format).
function errorMessage(detail) {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail.map((d) => `${d.loc?.slice(1).join(".")}: ${d.msg}`).join("; ");
  }
  return "Something went wrong";
}

async function request(path, { method = "GET", body, auth = true } = {}) {
  // FormData is sent as multipart; the browser adds the Content-Type with its boundary.
  const isForm = body instanceof FormData;
  const headers = {};
  if (body && !isForm) headers["Content-Type"] = "application/json";
  const token = getToken();
  if (auth && token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: isForm ? body : body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, errorMessage(data?.detail));
  return data;
}

// <img src> cannot send the Authorization header, so protected images are
// downloaded here and shown through an object URL instead.
async function requestBlob(path) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_URL}${path}`, { method: "GET", headers });
  if (!res.ok) throw new ApiError(res.status, "Could not load the image");
  return res.blob();
}

function mealPostForm({ recipeId, description, images = [] }) {
  const form = new FormData();
  form.append("recipe_id", recipeId);
  if (description) form.append("description", description);
  images.forEach((image) => form.append("images", image));
  return form;
}

function mealPostUpdateForm({ description, removeImageIds = [], images = [] }) {
  const form = new FormData();
  if (description !== undefined) form.append("description", description ?? "");
  removeImageIds.forEach((id) => form.append("remove_image_ids", String(id)));
  images.forEach((image) => form.append("images", image));
  return form;
}

function feedQuery({ beforeId, limit } = {}) {
  const params = new URLSearchParams();
  if (beforeId != null) params.set("before_id", beforeId);
  if (limit != null) params.set("limit", limit);
  const query = params.toString();
  return query ? `?${query}` : "";
}

export const api = {
  register: (body)       => request("/api/v1/auth/register", { method: "POST", body, auth: false }),
  login: (body)          => request("/api/v1/auth/login", { method: "POST", body, auth: false }),
  changePassword: (body) => request("/api/v1/auth/change-password", { method: "POST", body }),
  changeUsername: (body) => request("/api/v1/auth/change-username", { method: "POST", body }),
  me: ()                 => request("/api/v1/auth/me"),
  searchUsers: (username) => request(`/api/v1/friends/search?${new URLSearchParams({ username })}`),
  listFriends: ()         => request("/api/v1/friends"),
  removeFriend: (friendUserId) => request(`/api/v1/friends/${friendUserId}`, {
    method: "DELETE",
  }),
  sendFriendRequest: (friendUserId) => request("/api/v1/friends/requests", {
    method: "POST",
    body: { friend_user_id: friendUserId },
  }),
  listFriendRequests: () => request("/api/v1/friends/requests"),
  listSentFriendRequests: () => request("/api/v1/friends/requests/sent"),
  cancelFriendRequest: (requestId) => request(`/api/v1/friends/requests/${requestId}`, {
    method: "DELETE",
  }),
  acceptFriendRequest: (requestId) => request(`/api/v1/friends/requests/${requestId}/accept`, {
    method: "POST",
  }),
  declineFriendRequest: (requestId) => request(`/api/v1/friends/requests/${requestId}/decline`, {
    method: "POST",
  }),

  // Households. Rename, delete, invite and member removal are owner-only;
  // the backend answers 403 for members and 404 for non-members.
  listHouseholds: ()          => request("/api/v1/households"),
  createHousehold: (body)     => request("/api/v1/households", { method: "POST", body }),
  getHousehold: (householdId) => request(`/api/v1/households/${householdId}`),
  updateHousehold: (householdId, body) => request(`/api/v1/households/${householdId}`, {
    method: "PATCH",
    body,
  }),
  deleteHousehold: (householdId) => request(`/api/v1/households/${householdId}`, {
    method: "DELETE",
  }),
  listHouseholdMembers: (householdId) => request(`/api/v1/households/${householdId}/members`),
  removeHouseholdMember: (householdId, userId) => request(
    `/api/v1/households/${householdId}/members/${userId}`,
    { method: "DELETE" },
  ),
  leaveHousehold: (householdId) => request(`/api/v1/households/${householdId}/members/me`, {
    method: "DELETE",
  }),
  inviteToHousehold: (householdId, friendUserId) => request(
    `/api/v1/households/${householdId}/invitations`,
    { method: "POST", body: { friend_user_id: friendUserId } },
  ),

  // The admin's side: open invitations of a household, and taking one back.
  listSentInvitations: (householdId) => request(`/api/v1/households/${householdId}/invitations`),
  cancelInvitation: (householdId, invitationId) => request(
    `/api/v1/households/${householdId}/invitations/${invitationId}`,
    { method: "DELETE" },
  ),

  // Invitations received by the current user. Accepting one is how a user joins a household.
  listInvitations: ()                => request("/api/v1/invitations"),
  acceptInvitation: (invitationId)   => request(`/api/v1/invitations/${invitationId}/accept`, {
    method: "POST",
  }),
  declineInvitation: (invitationId)  => request(`/api/v1/invitations/${invitationId}/decline`, {
    method: "POST",
  }),

  // Shopping lists are household-scoped and persist across sessions.
  getShoppingList: (householdId) => request(
    `/api/v1/shopping-list${householdId ? `?${new URLSearchParams({ household_id: householdId })}` : ""}`,
  ),
  generateShoppingList: (householdId) => request(
    `/api/v1/shopping-list/generate?${new URLSearchParams({ household_id: householdId })}`,
    { method: "POST" },
  ),
  addShoppingListEntry: (householdId, body) => request(
    `/api/v1/shopping-list/entries?${new URLSearchParams({ household_id: householdId })}`,
    { method: "POST", body },
  ),
  updateShoppingListEntry: (householdId, entryId, body) => request(
    `/api/v1/shopping-list/entries/${entryId}?${new URLSearchParams({ household_id: householdId })}`,
    { method: "PATCH", body },
  ),
  removeShoppingListEntry: (householdId, entryId) => request(
    `/api/v1/shopping-list/entries/${entryId}?${new URLSearchParams({ household_id: householdId })}`,
    { method: "DELETE" },
  ),
  clearShoppingList: (householdId) => request(
    `/api/v1/shopping-list?${new URLSearchParams({ household_id: householdId })}`,
    { method: "DELETE" },
  ),
  completeShoppingList: (householdId, body) => request(
    `/api/v1/shopping-list/complete?${new URLSearchParams({ household_id: householdId })}`,
    { method: "POST", body },
  ),
  listShoppingHistory: (householdId) => request(
    `/api/v1/shopping-list/history${householdId ? `?${new URLSearchParams({ household_id: householdId })}` : ""}`,
  ),
  readdShoppingTrip: (householdId, tripId) => request(
    `/api/v1/shopping-list/history/${tripId}/readd?${new URLSearchParams({ household_id: householdId })}`,
    { method: "POST" },
  ),
  deleteShoppingTrip: (householdId, tripId) => request(
    `/api/v1/shopping-list/history/${tripId}?${new URLSearchParams({ household_id: householdId })}`,
    { method: "DELETE" },
  ),

  // Anyone's public profile, and the meals they shared (paged like the feeds).
  getUserProfile: (userId) => request(`/api/v1/users/${userId}`),
  listUserPosts: (userId, options) =>
    request(`/api/v1/users/${userId}/posts${feedQuery(options)}`),

  // Global Feed, newest first. Pass the previous page's next_before_id as beforeId.
  listMealPosts: (options) => request(`/api/v1/posts${feedQuery(options)}`),
  // Friends Feed: accepted friends' posts and your own, paged like the Global Feed.
  listFriendsMealPosts: (options) => request(`/api/v1/posts/friends${feedQuery(options)}`),
  // Friend posts published since you last opened the Friends Feed: { count }.
  countUnseenFriendPosts: () => request("/api/v1/posts/friends/unseen-count"),
  markFriendPostsSeen: ()    => request("/api/v1/posts/friends/seen", { method: "POST" }),
  // Your own posts are only listed here (the My posts page), not in the feeds.
  listMyMealPosts: (options) => request(`/api/v1/posts/mine${feedQuery(options)}`),
  countMyMealPosts: ()       => request("/api/v1/posts/mine/count"),
  // Both answer with the post's current counts and your own reaction.
  setPostReaction: (postId, reaction) => request(`/api/v1/posts/${postId}/reaction`, {
    method: "PUT",
    body: { reaction },
  }),
  removePostReaction: (postId) => request(`/api/v1/posts/${postId}/reaction`, {
    method: "DELETE",
  }),
  // A post's comments, newest first, paged like the feeds.
  listComments: (postId, options) =>
    request(`/api/v1/posts/${postId}/comments${feedQuery(options)}`),
  addComment: (postId, body) => request(`/api/v1/posts/${postId}/comments`, {
    method: "POST",
    body: { body },
  }),
  deleteComment: (postId, commentId) =>
    request(`/api/v1/posts/${postId}/comments/${commentId}`, { method: "DELETE" }),
  fetchImage: (path)       => requestBlob(path),
  // A post shares one recipe; photos are optional and moderated by the backend.
  publishMealPost: (meal)  => request("/api/v1/posts", {
    method: "POST",
    body: mealPostForm(meal),
  }),
  updateMealPost: (postId, meal) => request(`/api/v1/posts/${postId}`, {
    method: "PATCH",
    body: mealPostUpdateForm(meal),
  }),
  deleteMealPost: (postId) => request(`/api/v1/posts/${postId}`, {
    method: "DELETE",
  }),
};