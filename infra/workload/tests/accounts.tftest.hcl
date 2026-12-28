# Offline tests of Identity Platform, Firestore, backup schedules, and
# security rules resources (B2). Mock providers only.

mock_provider "google" {
  mock_data "google_secret_manager_secret_version" {
    defaults = {
      secret_data = "mock-oauth-secret-value\n"
    }
  }
}

mock_provider "google-beta" {
  mock_data "google_firebase_web_app_config" {
    defaults = {
      api_key = "mock-public-web-api-key"
    }
  }
}

variables {
  environment     = "dev"
  project_id      = "u8g2gl-test"
  alert_email     = "alerts@example.invalid"
  landing_domain  = "dev.u8g2gl.com"
  designer_domain = "design.dev.u8g2gl.com"
}

run "accounts_off_by_default" {
  command = apply

  assert {
    condition     = length(google_identity_platform_config.this) == 0 && length(google_firestore_database.default) == 0 && length(google_firebaserules_release.firestore) == 0 && length(google_firestore_backup_schedule.daily) == 0 && length(google_firestore_backup_schedule.weekly) == 0
    error_message = "No account or Firestore resources should exist when enable_accounts is false."
  }
  assert {
    condition     = output.firebase_web_config == null && output.firestore_rules_release == ""
    error_message = "Account outputs must stay empty when enable_accounts is false."
  }
}

run "dev_accounts_identity_and_firestore" {
  command = apply

  variables {
    enable_accounts        = true
    github_oauth_client_id = "gh-client-id"
    google_oauth_client_id = "google-client-id.apps.googleusercontent.com"
  }

  assert {
    condition     = tolist(google_identity_platform_config.this[0].authorized_domains) == tolist(["design.dev.u8g2gl.com", "localhost"])
    error_message = "dev authorized_domains must be design.dev.u8g2gl.com and localhost."
  }
  assert {
    condition     = google_identity_platform_config.this[0].sign_in[0].allow_duplicate_emails == false
    error_message = "One account per email address must be enforced."
  }
  assert {
    condition     = google_identity_platform_config.this[0].sign_in[0].email[0].enabled == false && google_identity_platform_config.this[0].sign_in[0].anonymous[0].enabled == false && google_identity_platform_config.this[0].sign_in[0].phone_number[0].enabled == false
    error_message = "Only GitHub and Google sign-in may be enabled (no email, anonymous, or phone)."
  }
  assert {
    condition     = google_identity_platform_config.this[0].client[0].permissions[0].disabled_user_signup == false && google_identity_platform_config.this[0].client[0].permissions[0].disabled_user_deletion == false
    error_message = "Sign-ups and self-deletion must both be enabled by default."
  }
  assert {
    condition     = google_identity_platform_default_supported_idp_config.github[0].idp_id == "github.com" && google_identity_platform_default_supported_idp_config.github[0].enabled && google_identity_platform_default_supported_idp_config.google[0].idp_id == "google.com" && google_identity_platform_default_supported_idp_config.google[0].enabled
    error_message = "Both GitHub and Google IdPs must be enabled."
  }
  assert {
    condition     = google_firestore_database.default[0].name == "(default)" && google_firestore_database.default[0].location_id == "europe-west2" && google_firestore_database.default[0].type == "FIRESTORE_NATIVE" && google_firestore_database.default[0].delete_protection_state == "DELETE_PROTECTION_ENABLED" && google_firestore_database.default[0].deletion_policy == "ABANDON"
    error_message = "Firestore (default) must be native, in europe-west2, with deletion protection enabled."
  }
  assert {
    condition     = google_firestore_backup_schedule.daily[0].retention == "604800s" && length(google_firestore_backup_schedule.daily[0].daily_recurrence) == 1
    error_message = "Daily backup schedule must retain backups for 7 days (604800s)."
  }
  assert {
    condition     = google_firestore_backup_schedule.weekly[0].retention == "2419200s" && google_firestore_backup_schedule.weekly[0].weekly_recurrence[0].day == "SUNDAY"
    error_message = "Weekly backup schedule must run on Sunday and retain backups for 28 days (2419200s)."
  }
  assert {
    condition     = google_firebaserules_release.firestore[0].name == "cloud.firestore" && google_firebaserules_release.firestore[0].ruleset_name == google_firebaserules_ruleset.firestore[0].name
    error_message = "The cloud.firestore release must point to the deployed firestore.rules ruleset."
  }
  assert {
    condition     = output.firebase_web_config.authDomain == "design.dev.u8g2gl.com" && output.firebase_web_config.projectId == "u8g2gl-test" && output.firebase_web_config.apiKey == "mock-public-web-api-key"
    error_message = "firebase_web_config must expose apiKey, authDomain (designer domain), projectId, and appId."
  }
}

run "prod_authorized_domains_exclude_localhost" {
  command = apply

  variables {
    environment     = "prod"
    landing_domain  = "u8g2gl.com"
    designer_domain = "design.u8g2gl.com"
    enable_accounts = true
  }

  assert {
    condition     = tolist(google_identity_platform_config.this[0].authorized_domains) == tolist(["design.u8g2gl.com"])
    error_message = "prod authorized_domains must contain only design.u8g2gl.com (never localhost)."
  }
}

run "closing_signups_keeps_self_deletion_enabled" {
  command = apply

  variables {
    enable_accounts = true
    allow_signups   = false
  }

  assert {
    condition     = google_identity_platform_config.this[0].client[0].permissions[0].disabled_user_signup == true && google_identity_platform_config.this[0].client[0].permissions[0].disabled_user_deletion == false
    error_message = "Closing sign-ups must block new registrations while keeping existing user self-deletion enabled."
  }
}
