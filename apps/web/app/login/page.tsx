import { LoginForm } from './LoginForm';

export default function LoginPage() {
  return (
    <>
      <h1>Log in</h1>
      <p className="mute">We send a 6-digit code to your mobile. New students sign up the same way.</p>
      <LoginForm />
    </>
  );
}
