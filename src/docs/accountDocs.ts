/**
 * LAYER    docs
 * ROLE     OpenAPI fragments for the implemented account operations.
 */

export const accountPaths = {
  "/account/register": {
    "post": {
      "tags": [
        "account"
      ],
      "operationId": "register",
      "summary": "Create an account and send the verification email",
      "description": "CSRF-exempt. Always 202 for a well-formed request: a new email gets an account (status active,\nemailVerifiedAt null) and a verification link (48 h); an existing email gets an \"account already\nexists\" email instead. The user signs in by opening the link (email-verification/confirm).\n",
      "security": [],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/RegisterRequest"
            }
          }
        }
      },
      "responses": {
        "202": {
          "$ref": "#/components/responses/Accepted"
        },
        "400": {
          "$ref": "#/components/responses/MalformedJson"
        },
        "422": {
          "$ref": "#/components/responses/ValidationFailed"
        },
        "429": {
          "$ref": "#/components/responses/RateLimited"
        }
      }
    }
  },
  "/account/email-verification": {
    "post": {
      "tags": [
        "account"
      ],
      "operationId": "resendEmailVerification",
      "summary": "Send a new verification link",
      "description": "CSRF-exempt (called from the sign-in page after 403 EMAIL_NOT_VERIFIED, no session exists).\nAlways 202; only an existing, unverified account gets an email. A new link invalidates older ones.\n",
      "security": [],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/EmailRequest"
            }
          }
        }
      },
      "responses": {
        "202": {
          "$ref": "#/components/responses/Accepted"
        },
        "400": {
          "$ref": "#/components/responses/MalformedJson"
        },
        "422": {
          "$ref": "#/components/responses/ValidationFailed"
        },
        "429": {
          "$ref": "#/components/responses/RateLimited"
        }
      }
    }
  },
  "/account/email-verification/confirm": {
    "post": {
      "tags": [
        "account"
      ],
      "operationId": "confirmEmailVerification",
      "summary": "Verify the email address and sign in",
      "description": "CSRF-exempt. Marks the email verified, consumes the token and opens a session (same cookies as\nauth login). A disabled account gets 403 FORBIDDEN and no session.\n",
      "security": [],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/TokenRequest"
            }
          }
        }
      },
      "responses": {
        "200": {
          "description": "Verified and signed in. Sets accessToken, refreshToken (httpOnly) and csrfToken cookies.",
          "headers": {
            "Set-Cookie": {
              "description": "accessToken; refreshToken (path /v1/auth); csrfToken",
              "schema": {
                "type": "string"
              }
            }
          },
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/UserEnvelope"
              }
            }
          }
        },
        "400": {
          "$ref": "#/components/responses/TokenInvalidOrMalformed"
        },
        "403": {
          "$ref": "#/components/responses/Forbidden"
        },
        "422": {
          "$ref": "#/components/responses/ValidationFailed"
        },
        "429": {
          "$ref": "#/components/responses/RateLimited"
        }
      }
    }
  },
  "/account/password-reset": {
    "post": {
      "tags": [
        "account"
      ],
      "operationId": "requestPasswordReset",
      "summary": "Send a password reset link",
      "description": "CSRF-exempt. Always 202; only an existing account gets an email (link valid 1 h).",
      "security": [],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/EmailRequest"
            }
          }
        }
      },
      "responses": {
        "202": {
          "$ref": "#/components/responses/Accepted"
        },
        "400": {
          "$ref": "#/components/responses/MalformedJson"
        },
        "422": {
          "$ref": "#/components/responses/ValidationFailed"
        },
        "429": {
          "$ref": "#/components/responses/RateLimited"
        }
      }
    }
  },
  "/account/password-reset/confirm": {
    "post": {
      "tags": [
        "account"
      ],
      "operationId": "confirmPasswordReset",
      "summary": "Set a new password with a reset token",
      "description": "CSRF-exempt. Sets the password, consumes the token, marks the email verified (the user proved\nownership) and revokes every refresh token of the user. Does not sign in: the user signs in next.\n",
      "security": [],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/PasswordResetConfirmRequest"
            }
          }
        }
      },
      "responses": {
        "204": {
          "description": "Password changed; all sessions revoked."
        },
        "400": {
          "$ref": "#/components/responses/TokenInvalidOrMalformed"
        },
        "422": {
          "$ref": "#/components/responses/ValidationFailed"
        },
        "429": {
          "$ref": "#/components/responses/RateLimited"
        }
      }
    }
  },
  "/account": {
    "patch": {
      "tags": [
        "account"
      ],
      "operationId": "updateProfile",
      "summary": "Update the caller's profile",
      "description": "Any signed-in user, own account only. Absent fields are unchanged; null clears an optional field.",
      "security": [
        {
          "accessCookie": []
        }
      ],
      "parameters": [
        {
          "$ref": "#/components/parameters/CsrfHeader"
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/UpdateProfileRequest"
            }
          }
        }
      },
      "responses": {
        "200": {
          "description": "Updated user",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/UserEnvelope"
              }
            }
          }
        },
        "400": {
          "$ref": "#/components/responses/MalformedJson"
        },
        "401": {
          "$ref": "#/components/responses/Unauthenticated"
        },
        "403": {
          "$ref": "#/components/responses/CsrfInvalid"
        },
        "422": {
          "$ref": "#/components/responses/ValidationFailed"
        },
        "429": {
          "$ref": "#/components/responses/RateLimited"
        }
      }
    }
  },
  "/account/password": {
    "put": {
      "tags": [
        "account"
      ],
      "operationId": "changePassword",
      "summary": "Change the caller's password",
      "description": "Requires the current password (wrong one -> 422 with details.fields.currentPassword =\n\"validation.currentPassword\"). Revokes every other refresh token of the user; the current session\nreceives fresh cookies.\n",
      "security": [
        {
          "accessCookie": []
        }
      ],
      "parameters": [
        {
          "$ref": "#/components/parameters/CsrfHeader"
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/ChangePasswordRequest"
            }
          }
        }
      },
      "responses": {
        "204": {
          "description": "Password changed"
        },
        "400": {
          "$ref": "#/components/responses/MalformedJson"
        },
        "401": {
          "$ref": "#/components/responses/Unauthenticated"
        },
        "403": {
          "$ref": "#/components/responses/CsrfInvalid"
        },
        "422": {
          "$ref": "#/components/responses/ValidationFailed"
        },
        "429": {
          "$ref": "#/components/responses/RateLimited"
        }
      }
    }
  },
  "/account/export": {
    "get": {
      "tags": [
        "account"
      ],
      "operationId": "exportAccountData",
      "summary": "Download all personal data of the caller (GDPR Art. 15 / 20)",
      "description": "JSON file (Content-Disposition attachment): profile, surf sessions, health follow-ups, organization\nmembership. Rate limited to 5 per hour per user. Never includes password hash or tokens.\n",
      "security": [
        {
          "accessCookie": []
        }
      ],
      "responses": {
        "200": {
          "description": "The caller's data",
          "headers": {
            "Content-Disposition": {
              "description": "attachment; filename=\"neptune-account-export.json\"",
              "schema": {
                "type": "string"
              }
            }
          },
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/AccountExport"
              }
            }
          }
        },
        "401": {
          "$ref": "#/components/responses/Unauthenticated"
        },
        "429": {
          "$ref": "#/components/responses/RateLimited"
        }
      }
    }
  },
  "/account/deletion": {
    "post": {
      "tags": [
        "account"
      ],
      "operationId": "requestAccountDeletion",
      "summary": "Delete the caller's account (GDPR Art. 17)",
      "description": "Requires the password (wrong one -> 422, details.fields.password = \"validation.currentPassword\").\nImmediately disables sign-in and revokes all sessions (cookies cleared); the purge job deletes the\nuser within 30 days: surf sessions are kept with userId NULL, memberships and tokens are deleted,\nhealth follow-ups deleted (Q-008 b). The only org admin of an organization that has other members gets\n409 CONFLICT until another admin exists. Sign-in then answers 403 ACCOUNT_DELETED. A confirmation email\n(language from Accept-Language, fr by default) gives the purge day.\n",
      "security": [
        {
          "accessCookie": []
        }
      ],
      "parameters": [
        {
          "$ref": "#/components/parameters/CsrfHeader"
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/AccountDeletionRequest"
            }
          }
        }
      },
      "responses": {
        "202": {
          "description": "Deletion scheduled; auth cookies cleared."
        },
        "400": {
          "$ref": "#/components/responses/MalformedJson"
        },
        "401": {
          "$ref": "#/components/responses/Unauthenticated"
        },
        "403": {
          "$ref": "#/components/responses/CsrfInvalid"
        },
        "409": {
          "$ref": "#/components/responses/Conflict"
        },
        "422": {
          "$ref": "#/components/responses/ValidationFailed"
        },
        "429": {
          "$ref": "#/components/responses/RateLimited"
        }
      }
    }
  }
} as const;

export const accountSchemas = {
  "AccountDeletionRequest": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "password"
    ],
    "properties": {
      "password": {
        "type": "string",
        "minLength": 1,
        "maxLength": 128
      }
    }
  },
  "AccountExport": {
    "type": "object",
    "required": [
      "exportedAt",
      "user",
      "surfSessions",
      "healthFollowUps",
      "consents",
      "emailVerifiedAt",
      "organizationMembership",
      "spotSubmissions"
    ],
    "description": "Full personal data (task 013). surfSessions items: id, spot {id, name, city}, times, durationMinutes,\ncrowd, products, pollution, notes, forecastAtSession (conditions copy), reviewStatus, photos (metadata, task 015). Typed loosely here.\n",
    "properties": {
      "consents": {
        "type": "object",
        "properties": {
          "healthConsentAt": {
            "type": "string",
            "format": "date-time",
            "nullable": true
          },
          "healthConsentVersion": {
            "type": "string",
            "nullable": true
          }
        }
      },
      "emailVerifiedAt": {
        "type": "string",
        "format": "date-time",
        "nullable": true
      },
      "organizationMembership": {
        "type": "object",
        "nullable": true
      },
      "spotSubmissions": {
        "type": "array",
        "items": {
          "type": "object"
        }
      },
      "exportedAt": {
        "type": "string",
        "format": "date-time"
      },
      "user": {
        "$ref": "#/components/schemas/User"
      },
      "surfSessions": {
        "type": "array",
        "items": {
          "type": "object"
        }
      },
      "healthFollowUps": {
        "type": "array",
        "items": {
          "type": "object"
        }
      }
    }
  },
  "RegisterRequest": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "email",
      "password",
      "displayName",
      "locale",
      "ageConfirmed"
    ],
    "properties": {
      "email": {
        "$ref": "#/components/schemas/Email"
      },
      "password": {
        "$ref": "#/components/schemas/NewPassword"
      },
      "displayName": {
        "type": "string",
        "minLength": 1,
        "maxLength": 50
      },
      "locale": {
        "$ref": "#/components/schemas/Locale"
      },
      "ageConfirmed": {
        "type": "boolean",
        "enum": [
          true
        ],
        "description": "The user confirms being 15 or older (Q-008 a)."
      }
    }
  },
  "Email": {
    "type": "string",
    "format": "email",
    "maxLength": 254
  },
  "NewPassword": {
    "type": "string",
    "minLength": 10,
    "maxLength": 128,
    "description": "10-128 characters; rejected when it equals the email (validation.passwordWeak)."
  },
  "Locale": {
    "type": "string",
    "enum": [
      "fr",
      "en"
    ]
  },
  "AcceptedBody": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "status"
    ],
    "properties": {
      "status": {
        "type": "string",
        "enum": [
          "accepted"
        ]
      }
    }
  },
  "ErrorCode": {
    "type": "string",
    "enum": [
      "VALIDATION_FAILED",
      "UNAUTHENTICATED",
      "INVALID_CREDENTIALS",
      "FORBIDDEN",
      "CSRF_INVALID",
      "NOT_FOUND",
      "CONFLICT",
      "RATE_LIMITED",
      "TOKEN_INVALID",
      "EMAIL_NOT_VERIFIED",
      "CONSENT_REQUIRED",
      "FORECAST_UNAVAILABLE",
      "INTERNAL_ERROR"
    ]
  },
  "EmailRequest": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "email",
      "locale"
    ],
    "properties": {
      "email": {
        "$ref": "#/components/schemas/Email"
      },
      "locale": {
        "$ref": "#/components/schemas/Locale"
      }
    }
  },
  "TokenRequest": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "token"
    ],
    "properties": {
      "token": {
        "type": "string",
        "minLength": 43,
        "maxLength": 43,
        "description": "base64url of 32 random bytes, from the email link"
      }
    }
  },
  "PasswordResetConfirmRequest": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "token",
      "newPassword"
    ],
    "properties": {
      "token": {
        "type": "string",
        "minLength": 43,
        "maxLength": 43
      },
      "newPassword": {
        "$ref": "#/components/schemas/NewPassword"
      }
    }
  },
  "UpdateProfileRequest": {
    "type": "object",
    "additionalProperties": false,
    "minProperties": 1,
    "properties": {
      "displayName": {
        "type": "string",
        "minLength": 1,
        "maxLength": 50
      },
      "preferredSport": {
        "type": "string",
        "nullable": true,
        "enum": [
          "surf",
          "bodyboard",
          "kitesurf",
          "windsurf",
          "sup",
          "swim",
          "other"
        ]
      },
      "homeRegion": {
        "type": "string",
        "nullable": true,
        "maxLength": 100
      }
    }
  },
  "ChangePasswordRequest": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "currentPassword",
      "newPassword"
    ],
    "properties": {
      "currentPassword": {
        "type": "string",
        "minLength": 1,
        "maxLength": 128
      },
      "newPassword": {
        "$ref": "#/components/schemas/NewPassword"
      }
    }
  }
} as const;

export const accountResponses = {
  "Accepted": {
    "description": "Request accepted; the same body whatever the email (no enumeration)",
    "content": {
      "application/json": {
        "schema": {
          "$ref": "#/components/schemas/AcceptedBody"
        }
      }
    }
  },
  "MalformedJson": {
    "description": "Request body is not valid JSON (code VALIDATION_FAILED, no details)",
    "content": {
      "application/json": {
        "schema": {
          "$ref": "#/components/schemas/ErrorResponse"
        }
      }
    }
  },
  "TokenInvalidOrMalformed": {
    "description": "Token unknown, expired or already used (code TOKEN_INVALID), or malformed JSON (code VALIDATION_FAILED)",
    "content": {
      "application/json": {
        "schema": {
          "$ref": "#/components/schemas/ErrorResponse"
        }
      }
    }
  },
  "Forbidden": {
    "description": "Account disabled (code FORBIDDEN)",
    "content": {
      "application/json": {
        "schema": {
          "$ref": "#/components/schemas/ErrorResponse"
        }
      }
    }
  },
  "Unauthenticated": {
    "description": "Missing, expired or invalid session (code UNAUTHENTICATED)",
    "content": {
      "application/json": {
        "schema": {
          "$ref": "#/components/schemas/ErrorResponse"
        }
      }
    }
  },
  "CsrfInvalid": {
    "description": "Missing or mismatching CSRF token (code CSRF_INVALID)",
    "content": {
      "application/json": {
        "schema": {
          "$ref": "#/components/schemas/ErrorResponse"
        }
      }
    }
  }
} as const;

export const accountParameters = {
  "CsrfHeader": {
    "name": "X-CSRF-Token",
    "in": "header",
    "required": true,
    "description": "Value of the csrfToken cookie (double-submit)",
    "schema": {
      "type": "string"
    }
  }
} as const;
