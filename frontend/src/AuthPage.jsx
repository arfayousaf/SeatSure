import { useState } from "react";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "";

export default function AuthPage({ mode, onLogin, onSwitch }) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const isSignup = mode === "signup";

  async function handleSubmit(event) {
    event.preventDefault();
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `${API_BASE}/api/auth/${isSignup ? "signup" : "login"}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "same-origin",
          body: JSON.stringify({
            full_name: fullName.trim(),
            email: email.trim(),
            password,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Authentication failed.");
      }

      setPassword("");
      onLogin(data.user);
    } catch (err) {
      setError(err.message || "Could not connect to SeatSure.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="auth-page">
      <div className="auth-card">
        <div className="eyebrow">
          <span className="eyebrow-line" />
          SEATSURE ACCOUNT
        </div>

        <h1>
          {isSignup ? "Create account" : "Welcome back"}
          <span className="heading-dot">.</span>
        </h1>

        <p className="auth-intro">
          {isSignup
            ? "Create an account to reserve your favourite cinema seats."
            : "Log in to manage your tickets and reservations."}
        </p>

        <form className="auth-form" onSubmit={handleSubmit}>
          {isSignup && (
            <label>
              Full name

              <input
                type="text"
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                placeholder="Your full name"
                maxLength={100}
                autoComplete="name"
                required
              />
            </label>
          )}

          <label>
            Email address

            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              maxLength={150}
              autoComplete="email"
              required
            />
          </label>

          <label>
            Password

            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={
                isSignup ? "At least 8 characters" : "Your password"
              }
              minLength={isSignup ? 8 : undefined}
              maxLength={128}
              autoComplete={isSignup ? "new-password" : "current-password"}
              required
            />
          </label>

          {error && (
            <div className="status-panel error-panel" role="alert">
              {error}
            </div>
          )}

          <button
            className="primary-button"
            type="submit"
            disabled={loading}
          >
            {loading
              ? "Please wait..."
              : isSignup
                ? "Create account"
                : "Log in"}
          </button>
        </form>

        <p className="auth-switch">
          {isSignup
            ? "Already have an account?"
            : "New to SeatSure?"}{" "}

          <button
            type="button"
            className="text-button"
            onClick={() => onSwitch(isSignup ? "login" : "signup")}
          >
            {isSignup ? "Log in" : "Sign up"}
          </button>
        </p>
      </div>
    </section>
  );
}