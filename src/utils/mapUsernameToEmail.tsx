export function usernameToEmail(username: string) {
  // internal mapping, change domain if you want real emails
  return `${username.trim().toLowerCase()}@local.yourapp`;
}