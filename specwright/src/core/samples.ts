const page = (title: string, body: string) => `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>${title}</title></head>
<body>
${body}
</body>
</html>`;

export const SAMPLES = [
  { name: 'Checkout', url: 'https://shop.example/checkout', html: page('Checkout | Example Shop', `<nav><a href="/">Shop</a> <a href="/basket">Basket</a> <a href="/help">Help</a></nav>
<h1>Checkout</h1>
<form action="/order" method="post">
  <h2>Delivery details</h2>
  <label>Full name <input name="name" autocomplete="name" required></label>
  <label for="mail">Email</label> <input id="mail" type="email" name="email" required>
  <label for="street">Street address</label> <input id="street" name="street" required minlength="5">
  <label for="zip">Zip code</label> <input id="zip" name="zip" required pattern="[0-9]{5}">
  <label for="country">Country</label>
  <select id="country" name="country" required><option value="">Choose a country</option><option>Canada</option><option>United States</option></select>
  <label for="qty">Quantity</label> <input id="qty" type="number" name="qty" min="1" max="9" value="1">
  <label><input type="checkbox" name="terms" required> I accept the terms</label>
  <input name="coupon">
  <button>Place order</button>
</form>
<img src="/cards.png">`) },
  { name: 'Sign in', url: 'https://app.example/login', html: page('Sign in | Example App', `<main>
<h1>Welcome back</h1>
<form aria-label="Sign in">
  <label for="user">Email address</label> <input id="user" type="email" required>
  <label for="pass">Password</label> <input id="pass" type="password" required minlength="8">
  <label><input type="checkbox"> Keep me signed in</label>
  <button type="submit">Sign in</button>
</form>
<a href="/reset">Forgot your password?</a> <a href="/join">Create an account</a>
</main>`) },
  { name: 'Contact', url: 'https://studio.example/contact', html: page('Contact us | Example Studio', `<h1>Contact us</h1>
<form>
  <input type="text" placeholder="Your name" required>
  <input type="email" placeholder="Your email" required>
  <label for="msg">Message</label> <textarea id="msg" required minlength="20"></textarea>
  <fieldset><legend>Reply by</legend><label><input type="radio" name="by" checked> Email</label> <label><input type="radio" name="by"> Phone</label></fieldset>
  <button type="submit">Send message</button>
  <button type="button"><svg></svg></button>
</form>`) },
];
