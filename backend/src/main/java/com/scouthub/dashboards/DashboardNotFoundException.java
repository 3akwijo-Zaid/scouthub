package com.scouthub.dashboards;

/** Unknown league code or club id on /dashboards. */
public class DashboardNotFoundException extends RuntimeException {

    public DashboardNotFoundException(String message) {
        super(message);
    }
}
