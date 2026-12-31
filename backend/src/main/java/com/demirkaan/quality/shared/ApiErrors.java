package com.demirkaan.quality.shared;

import java.sql.SQLException;
import java.util.List;
import java.util.Map;
import org.hibernate.exception.ConstraintViolationException;
import org.jspecify.annotations.Nullable;
import org.postgresql.util.PSQLException;
import org.springframework.dao.ConcurrencyFailureException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

/** Turns exceptions into one format (RFC 9457) with a "code" that the pages can rely on. */
@RestControllerAdvice
class ApiErrors extends ResponseEntityExceptionHandler {

    record FieldError(String field, String message) {}

    /** Constraints that a user can run into, also when two requests arrive at the same moment. */
    private static final Map<String, String> CONSTRAINTS = Map.of(
            "app_user_email_key", "This e-mail address already has an account.",
            "product_code_key", "Another product already uses this code.",
            "defect_type_code_key", "Another defect type already uses this code.",
            "inspection_plan_one_draft", "This product already has a draft plan.",
            "inspection_plan_product_id_revision_key", "This product already has a draft plan.",
            "lot_number_key", "Another lot already uses this number.",
            "inspection_one_open_per_lot", "This lot is already being inspected.");

    @ExceptionHandler
    ResponseEntity<ProblemDetail> handle(ApiException e) {
        ProblemDetail problem = problem(e.status(), e.code(), String.valueOf(e.getMessage()));
        String field = e.field();
        if (field != null) {
            problem.setProperty("errors", List.of(new FieldError(field, String.valueOf(e.getMessage()))));
        }
        return ResponseEntity.status(e.status()).body(problem);
    }

    @ExceptionHandler
    ResponseEntity<ProblemDetail> handle(ConcurrencyFailureException e) {
        return handle(ApiException.stale());
    }

    @ExceptionHandler
    ResponseEntity<ProblemDetail> handle(DataIntegrityViolationException e) {
        if (isUnusableValue(e)) {
            return ResponseEntity.badRequest()
                    .body(problem(
                            HttpStatus.BAD_REQUEST,
                            "invalid",
                            "A value cannot be saved. Look for unusual characters and very large numbers."));
        }
        String constraint = constraintName(e);
        String message = constraint == null ? null : CONSTRAINTS.get(constraint);
        if (message == null) {
            // The application should have refused this earlier, so it is a bug.
            logger.error("Unexpected violation of " + constraint, e);
            return ResponseEntity.internalServerError()
                    .body(problem(HttpStatus.INTERNAL_SERVER_ERROR, "internal", "The server could not save this."));
        }
        return handle(ApiException.conflict("duplicate", message));
    }

    /** Class 22 of the SQL standard: a zero byte in a text, or a number or date that is out of range. */
    private static boolean isUnusableValue(Throwable e) {
        for (Throwable cause = e; cause != null; cause = cause.getCause()) {
            if (cause instanceof SQLException sql
                    && sql.getSQLState() != null
                    && sql.getSQLState().startsWith("22")) {
                return true;
            }
        }
        return false;
    }

    private static @Nullable String constraintName(Throwable e) {
        for (Throwable cause = e; cause != null; cause = cause.getCause()) {
            if (cause instanceof ConstraintViolationException violation) {
                return violation.getConstraintName();
            }
            if (cause instanceof PSQLException sql && sql.getServerErrorMessage() != null) {
                return sql.getServerErrorMessage().getConstraint();
            }
        }
        return null;
    }

    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(
            MethodArgumentNotValidException e, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        ProblemDetail problem = problem(HttpStatus.BAD_REQUEST, "invalid", "Some fields need to be corrected.");
        problem.setProperty(
                "errors",
                e.getBindingResult().getFieldErrors().stream()
                        .map(error -> new FieldError(error.getField(), String.valueOf(error.getDefaultMessage())))
                        .toList());
        return ResponseEntity.badRequest().body(problem);
    }

    static ProblemDetail problem(HttpStatus status, String code, String detail) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, detail);
        problem.setProperty("code", code);
        return problem;
    }
}
