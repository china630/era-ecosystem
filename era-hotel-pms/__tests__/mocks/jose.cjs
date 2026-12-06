/** CJS stand-in. The real `jose` package is ESM-only and Jest cannot load it. */
class SignJWT {
  setProtectedHeader() {
    return this;
  }
  setIssuedAt() {
    return this;
  }
  setExpirationTime() {
    return this;
  }
  async sign() {
    return "test-token";
  }
}

async function jwtVerify() {
  throw new Error("invalid token");
}

module.exports = { SignJWT, jwtVerify };
