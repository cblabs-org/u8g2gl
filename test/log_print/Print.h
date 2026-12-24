/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/log_print/Print.h
 *
 * Purpose: An Arduino-shaped Print for test_log_print: the overloads a real
 *          Arduino core's Print has (print/println of text, characters and
 *          numbers, write of a string), each ending in the subclass's
 *          write(), so u8g2gl_log's real-Arduino path is
 *          compiled and run on the host. test/real_u8g2/Print.h has write()
 *          only, which is all U8G2 needs; this one is what a sketch calls.
 *
 * Description: Header-only and heap-free. Numbers are decimal only; Arduino's
 *              base argument is not modelled, because nothing here uses it.
 *              printf() is Arduino ESP32's, which u8g2gl_log hides with its
 *              own; it is declared here so the hiding is real.
 *
 * Exported Classes:
 * - Print: Arduino's output base, as a sketch sees it
 *     Write:   write() of a byte, a buffer or a string; the byte one is pure
 *     Print:   print() of text, a character and the four integer types
 *     Println: println() of the same, each ending "\r\n"
 *     Printf:  printf(), as Arduino ESP32 declares it
 */
#ifndef U8G2GL_LOG_PRINT_PRINT_H
#define U8G2GL_LOG_PRINT_PRINT_H

#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

class Print {
public:
    virtual ~Print() = default;

    /** @brief Write one byte; returns the number of bytes written. */
    virtual size_t write(uint8_t value) = 0;

    /** @brief Write a buffer byte by byte; returns the number of bytes written. */
    virtual size_t write(const uint8_t* buffer, size_t size) {
        size_t written = 0;
        while (size > 0) {
            written += write(*buffer++);
            --size;
        }
        return written;
    }

    /** @brief Write a NUL-terminated string. */
    size_t write(const char* text) {
        return text == nullptr ? 0 : write(reinterpret_cast<const uint8_t*>(text), strlen(text));
    }

    // print(): the value as text, through write(); integers in decimal.
    size_t print(const char* text) { return write(text); }
    size_t print(char c) { return write(static_cast<uint8_t>(c)); }
    size_t print(int value) { return print(static_cast<long>(value)); }
    size_t print(unsigned int value) { return print(static_cast<unsigned long>(value)); }
    size_t print(long value) {
        char digits[24];
        snprintf(digits, sizeof(digits), "%ld", value);
        return write(digits);
    }
    size_t print(unsigned long value) {
        char digits[24];
        snprintf(digits, sizeof(digits), "%lu", value);
        return write(digits);
    }

    /** @brief Arduino ends a line with "\r\n". */
    size_t println() { return write("\r\n"); }
    size_t println(const char* text) { return print(text) + println(); }
    size_t println(char c) { return print(c) + println(); }
    size_t println(int value) { return print(value) + println(); }
    size_t println(unsigned int value) { return print(value) + println(); }
    size_t println(long value) { return print(value) + println(); }
    size_t println(unsigned long value) { return print(value) + println(); }

    /** @brief ESP32 Arduino's printf, which may allocate there; u8g2gl_log hides it. */
    size_t printf(const char* format, ...) __attribute__((format(printf, 2, 3)));
};

#endif // U8G2GL_LOG_PRINT_PRINT_H
