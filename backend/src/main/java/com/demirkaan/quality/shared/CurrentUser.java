package com.demirkaan.quality.shared;

import java.util.UUID;

/** The person who sent the request, read from the database for every request. */
public record CurrentUser(UUID id, String email, String fullName, Role role, boolean mustChangePassword) {}
