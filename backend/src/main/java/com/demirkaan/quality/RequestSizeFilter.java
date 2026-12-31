package com.demirkaan.quality;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ReadListener;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletInputStream;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Refuses large requests before anything reads them. The limits on single fields come too late for that, because they
 * are checked when the whole request is already in memory.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
class RequestSizeFilter extends OncePerRequestFilter {

    /** The largest real request is an inspection with thousands of values, about 1 MB. */
    static final int LIMIT = 2 * 1024 * 1024;

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        if (request.getContentLengthLong() > LIMIT) {
            response.setStatus(HttpServletResponse.SC_REQUEST_ENTITY_TOO_LARGE);
            response.setHeader("Connection", "close");
            return;
        }
        chain.doFilter(new Limited(request), response);
    }

    /** For a request that does not say its size in advance. */
    private static class Limited extends HttpServletRequestWrapper {

        private Limited(HttpServletRequest request) {
            super(request);
        }

        @Override
        public ServletInputStream getInputStream() throws IOException {
            ServletInputStream input = super.getInputStream();
            return new ServletInputStream() {
                private int read;

                @Override
                public int read() throws IOException {
                    int value = input.read();
                    count(value < 0 ? 0 : 1);
                    return value;
                }

                @Override
                public int read(byte[] target, int offset, int length) throws IOException {
                    int bytes = input.read(target, offset, length);
                    count(Math.max(bytes, 0));
                    return bytes;
                }

                private void count(int bytes) throws IOException {
                    read += bytes;
                    if (read > LIMIT) {
                        throw new IOException("The request is larger than " + LIMIT + " bytes");
                    }
                }

                @Override
                public boolean isFinished() {
                    return input.isFinished();
                }

                @Override
                public boolean isReady() {
                    return input.isReady();
                }

                @Override
                public void setReadListener(ReadListener listener) {
                    input.setReadListener(listener);
                }
            };
        }
    }
}
