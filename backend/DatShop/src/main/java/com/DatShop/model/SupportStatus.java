package com.DatShop.model;

public enum SupportStatus {
    /** Created by a customer, no staff member assigned yet. */
    WAITING,
    /** Claimed by exactly one STAFF/ADMIN. */
    ASSIGNED,
    CLOSED
}
