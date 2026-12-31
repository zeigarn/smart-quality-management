package com.demirkaan.quality.shared;

import java.util.List;

/** One page of a list, and how many records there are in total. */
public record Page<T>(List<T> items, long total, int page, int size) {

    public static final int SIZE = 25;

    public static int offset(int page) {
        if (page < 0 || page > 100_000) {
            throw ApiException.invalid("page", "The page number is out of range.");
        }
        return page * SIZE;
    }

    public static <T> Page<T> of(List<T> items, long total, int page) {
        return new Page<>(items, total, page, SIZE);
    }
}
