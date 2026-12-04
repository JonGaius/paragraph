// The Paragraph runtime: helper functions called by the generated assembly.
// Compiled by clang together with every Paragraph program.
//
// Every value travels as 64 bits (V):
//   - a number or a bool: the bits of a double (true = 1.0, false = 0.0);
//   - a text or a letter: the address of a C string (UTF-8, ended by a zero byte);
//   - an array or a map: the address of a PgArray / PgMap.
// Memory (v0.14): every block is reserved through the garbage collector below (gc_alloc), which frees
// the blocks that the program cannot reach any more. Since v1.8, the small blocks live in pages, one size
// of place per page, taken from a free list.
//
// Functions that can fail receive a "ctx": the text "Error at <file>, line L, column C: ",
// followed by a zero byte and the name of the value concerned ("tab"), for the message.
//
// Errors (v0.8): every error goes through pg_raise. If a "try_it" is waiting, the program jumps
// back to it (longjmp); otherwise the error is printed and the program stops with code 1.

#define _GNU_SOURCE   // Linux (v0.17): asprintf, localtime_r… are declared
#include <math.h>
#include <setjmp.h>
#include <stdarg.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>
#include <ctype.h>
#include <dirent.h>
#include <errno.h>
#include <sys/stat.h>
#include <sys/wait.h>
#if defined(__APPLE__)
#include <mach-o/getsect.h>
#include <mach-o/ldsyms.h>
#endif

// ---------- memory: a conservative garbage collector (v0.14, pages since v1.8) ----------
//
// Every block has a small header (its size, a mark). The small blocks (up to 512 bytes) live in pages of
// 256 KB, one size of place per page (32, 48, 64… 528 bytes with the header): a free place is kept in a
// list for its size, so reserving one is taking the head of a list. A page is aligned on 256 KB: the page
// of an address is found by clearing its low bits, then looked for in a small table of the pages.
// The bigger blocks are reserved one by one (malloc) and listed in a hash table of addresses.
// When enough memory was reserved since the last time, the collector:
//   1. MARKS every block reachable from the roots: the stack of the program (from main down to here),
//      the registers (saved on the stack by setjmp), and the data segment (constants of the program,
//      variables of this runtime). Inside a marked block, every 64-bit word is looked at too;
//   2. SWEEPS: the blocks that were not marked are freed (a small one goes back to the list of its size).
// "Conservative": any 64-bit word that points to a block counts as a reference, even if it is really a
// number (on the stack, a word that points inside a block counts too: a C loop may only keep a pointer
// that moves along a text). At worst a block is kept for nothing; a block in use is never freed.
// PG_GC_STRESS=1 in the environment collects at every allocation (to test the collector);
// PG_GC_REPORT=1 prints what it did when the program ends.

typedef struct GcHeader {
  size_t size;
  uint32_t mark;
  uint32_t atomic;        // 1: a text, no address inside, nothing to look at; 2: a free place of a page
} GcHeader;

enum { GC_FREE = 2 };
#define GC_PAGE ((uintptr_t)256 * 1024)
#define GC_PAGE_START 64                 // the page header, then the places
#define GC_CLASSES 32                    // places of 32, 48 … 528 bytes (16 bytes of header, then the block)

typedef struct GcPage {
  size_t place;            // the size of a place, header included
  size_t count;            // how many places the page has
  size_t used;             // places given out at least once (the next ones were never used)
} GcPage;

static uintptr_t *gc_pages = NULL;    // the pages (0 = empty place in this hash table)
static size_t gc_pages_capacity = 0, gc_pages_count = 0;
static GcPage *gc_open[GC_CLASSES + 1];   // the page of each size that still has never-used places
static void *gc_free_list[GC_CLASSES + 1];

static uintptr_t *gc_table = NULL;   // addresses of the big blocks (0 = empty place)
static size_t gc_capacity = 0, gc_count = 0;
static size_t gc_since = 0;          // bytes reserved since the last collection
static size_t gc_threshold = 8u << 20;
static int gc_stress = -1;
static char *gc_stack_top = NULL;    // the frame of main: set by pg_start
static uintptr_t *gc_marks = NULL;   // blocks marked but not looked into yet
static size_t gc_marks_length = 0, gc_marks_capacity = 0;
static size_t gc_collections = 0, gc_freed = 0, gc_kept = 0;

static void gc_out_of_memory(void) {
  fputs("Error: not enough memory\n", stderr);
  exit(1);
}

static size_t gc_hash(uintptr_t p) {
  uint64_t x = (uint64_t)(p >> 4) * 0x9E3779B97F4A7C15ull;
  return (size_t)(x ^ (x >> 29)); // the high bits are the well mixed ones
}

static void gc_put(uintptr_t *table, size_t capacity, uintptr_t p) {
  size_t i = gc_hash(p) & (capacity - 1);
  while (table[i]) i = (i + 1) & (capacity - 1);
  table[i] = p;
}

static int gc_in(const uintptr_t *table, size_t capacity, uintptr_t p) {
  if (!capacity) return 0;
  size_t i = gc_hash(p) & (capacity - 1);
  while (table[i]) {
    if (table[i] == p) return 1;
    i = (i + 1) & (capacity - 1);
  }
  return 0;
}

/** Adds p to a hash table, made twice bigger when it is half full. */
static void gc_add(uintptr_t **table, size_t *capacity, size_t *count, uintptr_t p) {
  if ((*count + 1) * 2 > *capacity) {
    size_t bigger = *capacity ? *capacity * 2 : 1024;
    uintptr_t *made = calloc(bigger, sizeof(uintptr_t));
    if (!made) gc_out_of_memory();
    for (size_t i = 0; i < *capacity; i++) if ((*table)[i]) gc_put(made, bigger, (*table)[i]);
    free(*table);
    *table = made;
    *capacity = bigger;
  }
  gc_put(*table, *capacity, p);
  (*count)++;
}

static GcHeader *gc_header(uintptr_t p) { return (GcHeader *)p - 1; }

/** The page that holds this address, or NULL. */
static GcPage *gc_page_of(uintptr_t p) {
  uintptr_t base = p & ~(GC_PAGE - 1);
  return gc_in(gc_pages, gc_pages_capacity, base) ? (GcPage *)base : NULL;
}

/** The block of a page whose place holds the address p (its start, or inside it), or 0. */
static uintptr_t gc_place_at(GcPage *page, uintptr_t p) {
  uintptr_t first = (uintptr_t)page + GC_PAGE_START;
  if (p < first) return 0;
  size_t k = (size_t)(p - first) / page->place;
  if (k >= page->used) return 0;
  uintptr_t block = first + k * page->place + sizeof(GcHeader);
  return gc_header(block)->atomic == GC_FREE ? 0 : block;
}

/** The exact start of a block (a word inside a block or in the data segment). */
static int gc_contains(uintptr_t p) {
  if ((p & 15) != 0) return 0; // blocks are aligned on 16 bytes
  GcPage *page = gc_page_of(p);
  if (page) return gc_place_at(page, p) == p;
  return gc_in(gc_table, gc_capacity, p);
}

static int gc_address_order(const void *x, const void *y) {
  uintptr_t a = *(const uintptr_t *)x, b = *(const uintptr_t *)y;
  return a < b ? -1 : a > b ? 1 : 0;
}

static void gc_mark_block(uintptr_t w) {
  GcHeader *h = gc_header(w);
  if (h->mark) return;
  h->mark = 1;
  if (h->atomic) return;
  if (gc_marks_length == gc_marks_capacity) {
    gc_marks_capacity = gc_marks_capacity ? gc_marks_capacity * 2 : 1024;
    gc_marks = realloc(gc_marks, gc_marks_capacity * sizeof(uintptr_t));
    if (!gc_marks) gc_out_of_memory();
  }
  gc_marks[gc_marks_length++] = w;
}

/** A word inside a block or in the data segment: only the exact start of a block counts. */
static void gc_mark_word(uintptr_t w) {
  if (gc_contains(w)) gc_mark_block(w);
}

/** The block that a word of the stack points to: its start, inside it, or just after it; or 0. */
static uintptr_t gc_stack_block(uintptr_t w) {
  for (int back = 0; back <= 1; back++) { // w, then the byte before it (a pointer just after a block)
    GcPage *page = gc_page_of(w - back);
    if (!page) continue;
    uintptr_t block = gc_place_at(page, w - back);
    if (block && w >= block && w <= block + gc_header(block)->size) return block;
  }
  return 0;
}

/**
 * The words of the stack: a C loop may only keep a pointer that moves along a text, so a word that points
 * INSIDE a block (or just after it) counts too. In a page, the place of the word says the block. For the
 * big blocks, the other words are sorted (there are few), then each block looks for one of them between
 * its start and its end.
 */
static void gc_mark_stack(const char *from, const char *to) {
  uintptr_t start = ((uintptr_t)from + 7) & ~(uintptr_t)7;
  size_t count = (size_t)(to - (const char *)start) / 8 + 1;
  uintptr_t *words = malloc(count * sizeof(uintptr_t));
  if (!words) gc_out_of_memory();
  size_t n = 0;
  for (const char *p = (const char *)start; p + 8 <= to; p += 8) {
    uintptr_t w;
    memcpy(&w, p, 8);
    uintptr_t block = gc_stack_block(w);
    if (block) gc_mark_block(block);
    else words[n++] = w;
  }
  if (gc_count) {
    qsort(words, n, sizeof(uintptr_t), gc_address_order);
    for (size_t i = 0; i < gc_capacity; i++) {
      uintptr_t block = gc_table[i];
      if (!block) continue;
      size_t lo = 0, hi = n; // the first word >= block
      while (lo < hi) {
        size_t mid = (lo + hi) / 2;
        if (words[mid] < block) lo = mid + 1;
        else hi = mid;
      }
      if (lo < n && words[lo] <= block + gc_header(block)->size) gc_mark_block(block);
    }
  }
  free(words);
}

static void gc_mark_range(const char *from, const char *to) {
  uintptr_t start = ((uintptr_t)from + 7) & ~(uintptr_t)7;
  for (const char *p = (const char *)start; p + 8 <= to; p += 8) {
    uintptr_t w;
    memcpy(&w, p, 8);
    gc_mark_word(w);
  }
}

// Tasks (v1.4): each one has its own stack; the collector scans them too (see the end of this file).
typedef struct PgJob {
  void *sp;               // where its stack stopped, when it is not running
  char *stack;            // its stack (not a block of the collector: scanned by hand)
  char *stack_top;
  int64_t state;          // 0 waiting or ready, 1 done, 2 stopped, 3 paused
  double wake;            // when it can run again
  uint64_t result;                    // what its action gave
  uint64_t (*entry)(uint64_t);        // the entry of its action (C convention)
  uint64_t env;                       // the action (its environment)
  void *handlers;         // its own try_it in waiting
  int64_t running_depth;
} PgJob;
static PgJob **jobs = NULL;          // a block of the collector, so the tasks are kept
static int64_t jobs_count = 0, jobs_capacity = 0;
static PgJob *current_job = NULL;    // the task running now, or 0 for the main program
static void *main_sp = NULL;         // where the stack of the main program stopped, while a task runs

static void gc_collect(void) {
  jmp_buf registers; // setjmp writes the registers here, on the stack: they get scanned with it
  setjmp(registers);

  volatile char here = 0;
  const char *low = (const char *)&registers < (const char *)&here ? (const char *)&registers : (const char *)&here;
  if (current_job) {
    // on the stack of a task: its stack, then the stack of the main program where it stopped
    gc_mark_stack(low, current_job->stack_top);
    gc_mark_stack(main_sp, gc_stack_top + 16);
  } else {
    gc_mark_stack(low, gc_stack_top + 16);
  }
  for (int64_t i = 0; i < jobs_count; i++) {
    PgJob *j = jobs[i];
    if (j != current_job && j->stack && (j->state == 0 || j->state == 3)) gc_mark_stack(j->sp, j->stack_top);
  }
#if defined(__APPLE__)
  unsigned long size = 0;
  uint8_t *data = getsegmentdata(&_mh_execute_header, "__DATA", &size);
  if (data) gc_mark_range((const char *)data, (const char *)data + size);
#else
  // Linux: the data and bss sections lie between these two symbols of the linker
  extern char __data_start[], _end[];
  gc_mark_range(__data_start, _end);
#endif
  while (gc_marks_length) {
    uintptr_t p = gc_marks[--gc_marks_length];
    gc_mark_range((const char *)p, (const char *)p + gc_header(p)->size);
  }
  // sweep: keep the marked blocks, free the others
  size_t kept = 0, live = 0;
  for (int c = 1; c <= GC_CLASSES; c++) gc_free_list[c] = NULL;
  for (size_t i = 0; i < gc_pages_capacity; i++) {
    if (!gc_pages[i]) continue;
    GcPage *page = (GcPage *)gc_pages[i];
    int c = (int)(page->place / 16) - 1;
    uintptr_t first = (uintptr_t)page + GC_PAGE_START;
    for (size_t k = 0; k < page->used; k++) {
      GcHeader *h = (GcHeader *)(first + k * page->place);
      if (h->atomic != GC_FREE && h->mark) {
        h->mark = 0;
        kept++;
        live += h->size;
        continue;
      }
      if (h->atomic != GC_FREE) {
        gc_freed += h->size;
        h->atomic = GC_FREE;
      }
      *(void **)(h + 1) = gc_free_list[c];
      gc_free_list[c] = h + 1;
    }
  }
  size_t big = 0;
  if (gc_capacity) {
    uintptr_t *table = calloc(gc_capacity, sizeof(uintptr_t));
    if (!table) gc_out_of_memory();
    for (size_t i = 0; i < gc_capacity; i++) {
      uintptr_t p = gc_table[i];
      if (!p) continue;
      GcHeader *h = gc_header(p);
      if (h->mark) {
        h->mark = 0;
        gc_put(table, gc_capacity, p);
        big++;
        live += h->size;
      } else {
        gc_freed += h->size;
        free(h);
      }
    }
    free(gc_table);
    gc_table = table;
  }
  gc_count = big;
  gc_kept = kept + big;
  gc_since = 0;
  gc_collections++;
  gc_threshold = live * 2 > (8u << 20) ? live * 2 : (8u << 20);
}

/** A place of a page, for a block of this size class: from the free list, or never used yet. */
static GcHeader *gc_take_place(int c) {
  void *p = gc_free_list[c];
  if (p) {
    gc_free_list[c] = *(void **)p;
    return gc_header((uintptr_t)p);
  }
  GcPage *page = gc_open[c];
  if (!page || page->used == page->count) {
    void *memory = NULL;
    if (posix_memalign(&memory, GC_PAGE, GC_PAGE) != 0) gc_out_of_memory();
    page = memory;
    page->place = (size_t)(c + 1) * 16;
    page->count = (GC_PAGE - GC_PAGE_START) / page->place;
    page->used = 0;
    gc_add(&gc_pages, &gc_pages_capacity, &gc_pages_count, (uintptr_t)page);
    gc_open[c] = page;
  }
  return (GcHeader *)((uintptr_t)page + GC_PAGE_START + page->used++ * page->place);
}

static void *gc_alloc(size_t size, int atomic) {
  if (gc_stack_top) {
    if (gc_stress < 0) gc_stress = getenv("PG_GC_STRESS") != NULL;
    if (gc_stress || gc_since > gc_threshold) gc_collect();
  }
  GcHeader *h;
  if (size <= GC_CLASSES * 16) {
    h = gc_take_place(size ? (int)((size + 15) / 16) : 1);
  } else {
    h = malloc(sizeof(GcHeader) + size);
    if (!h) gc_out_of_memory();
    gc_add(&gc_table, &gc_capacity, &gc_count, (uintptr_t)(h + 1));
  }
  h->size = size;
  h->mark = 0;
  h->atomic = (uint32_t)atomic;
  gc_since += size;
  return h + 1;
}

static void *gc_calloc(size_t count, size_t size) {
  void *p = gc_alloc(count * size, 0);
  memset(p, 0, count * size);
  return p;
}

static void *gc_realloc(void *old, size_t size) {
  if (!old) return gc_alloc(size, 0);
  GcHeader *h = gc_header((uintptr_t)old);
  // still room in its place of a page: the same block, longer
  if (h->size <= GC_CLASSES * 16 && size <= GC_CLASSES * 16 && (size + 15) / 16 <= (h->size + 15) / 16 && size) {
    h->size = size;
    return old;
  }
  void *p = gc_alloc(size, (int)h->atomic); // the old block is freed by a later collection
  memcpy(p, old, h->size < size ? h->size : size);
  return p;
}

static int gc_vasprintf(char **out, const char *format, va_list args) {
  va_list copy;
  va_copy(copy, args);
  int n = vsnprintf(NULL, 0, format, copy);
  va_end(copy);
  if (n < 0) { *out = NULL; return n; }
  *out = gc_alloc((size_t)n + 1, 1);
  vsnprintf(*out, (size_t)n + 1, format, args);
  return n;
}

static int gc_asprintf(char **out, const char *format, ...) {
  va_list args;
  va_start(args, format);
  int n = gc_vasprintf(out, format, args);
  va_end(args);
  return n;
}

/** asprintf for the generated code (texts built while running: "{x}", a + b). */
int pg_asprintf(char **out, const char *format, ...) {
  va_list args;
  va_start(args, format);
  int n = gc_vasprintf(out, format, args);
  va_end(args);
  return n;
}

/** How the collector is doing (for the tests). */
void pg_gc_report(void) {
  fprintf(stderr, "gc: %zu collections, %zu blocks kept by the last one, %zu bytes freed\n", gc_collections, gc_kept, gc_freed);
}

// From here on, every reservation of the runtime goes through the collector.
#define malloc(n) gc_alloc((n), 0)
#define calloc(n, m) gc_calloc((n), (m))
#define realloc(p, n) gc_realloc((p), (n))
#define asprintf gc_asprintf
#define vasprintf gc_vasprintf

typedef uint64_t V;

typedef struct {
  int64_t length;
  int64_t capacity;
  V *items;
} PgArray;

typedef struct {
  int64_t length;
  int64_t capacity;
  V *keys;
  V *values;
} PgMap;

// What the items are, to compare and show them. KIND_RAW compares the 64 bits themselves (objects).
enum { KIND_NUMBER = 0, KIND_TEXT = 1, KIND_LETTER = 2, KIND_BOOL = 3, KIND_RAW = 4,
       KIND_INT64 = 5, KIND_UINT64 = 6, KIND_EXACT = 7 };   // v0.17: wide numbers, 64-bit integers

// ---------- type descriptions (v0.9), written by the compiler in the .data section ----------
// They let the runtime show and compare any value: arrays of objects, objects with arrays…

typedef struct TypeDesc {
  int64_t kind;      // TYPE_* below
  const void *a;     // array: item type; map: key type; object: class; choice: names
  const void *b;     // map: value type; choice: number of choices
} TypeDesc;

typedef struct ClassDesc {
  const char *name;
  int64_t count;                // number of fields
  const char **names;           // field names (0 for a private field: it is not shown)
  const TypeDesc **types;       // field types
  const struct ClassDesc *parent;   // v0.16: "from …", or 0
  int64_t can_count;            // v0.16: the abilities written after "can"
  const char **can;
} ClassDesc;

// v0.16: field 0 of every object is its class (the lowest bit: "locked"); the fields start at 1.
#define OBJECT_LOCKED 1u
static const ClassDesc *class_of(V object) { return (const ClassDesc *)(uintptr_t)(((V *)(uintptr_t)object)[0] & ~(V)OBJECT_LOCKED); }

enum { TYPE_NUMBER = 0, TYPE_TEXT = 1, TYPE_LETTER = 2, TYPE_BOOL = 3, TYPE_CHOICE = 4, TYPE_ARRAY = 5, TYPE_MAP = 6, TYPE_OBJECT = 7,
       TYPE_LIST = 8, TYPE_SET = 9, TYPE_DOCUMENT = 10, TYPE_DATE = 11, TYPE_TIME = 12, TYPE_DATETIME = 13, TYPE_DURATION = 14,
       TYPE_EXACT = 15, TYPE_FLOAT = 16 };
V pg_exact_text(V value);
V pg_float_text(V value);

struct PgDoc;
static int64_t doc_tag(V v);
static char *date_text(double days);
static char *time_text(double t);
static char *datetime_text(double t);
static char *duration_text(V v);
static char *task_text(V v);
static char *doc_text(struct PgDoc *d);
static int doc_equal(struct PgDoc *a, struct PgDoc *b);
static double duration_total(V d);
static void append(char **out, size_t *len, size_t *cap, const char *s);

// ---------- conversions ----------

static double num(V v) { double x; memcpy(&x, &v, 8); return x; }
static V from_num(double x) { V v; memcpy(&v, &x, 8); return v; }
static const char *str(V v) { return (const char *)(uintptr_t)v; }
static V from_str(const char *s) { return (V)(uintptr_t)s; }
static PgArray *arr(V v) { return (PgArray *)(uintptr_t)v; }
static PgMap *map(V v) { return (PgMap *)(uintptr_t)v; }
static V from_ptr(void *p) { return (V)(uintptr_t)p; }

// ---------- a program written in French (v1.9) ----------
// A program whose bof says langue = "fr" calls pg_french() first: the runtime then gives its messages,
// true / false / nothing, the names of the months and of the days, in French. The French formats take
// the same values in the same order as the English ones ("%.0s" skips one that French does not need).

static int french = 0;

void pg_french(void) { french = 1; }

#define FR(english, in_french) (french ? (in_french) : (english))

static const char *FRENCH_TEXTS[][2] = {
  { "%.15g does not fit in %s %s (%s)", "%.15g ne tient pas dans un %.0s%s (%s)" },
  { "%.15g does not fit in a bigint (-9223372036854775808 to 9223372036854775807)", "%.15g ne tient pas dans un bigint (-9223372036854775808 à 9223372036854775807)" },
  { "%.15g does not fit in an unsigned bigint (0 to 18446744073709551615)", "%.15g ne tient pas dans un unsigned bigint (0 à 18446744073709551615)" },
  { "%.15g is not a whole number, it cannot go in %s %s", "%.15g n'est pas un nombre entier, il ne peut pas aller dans un %.0s%s" },
  { "%.15g is not a whole number, it has no %s writing", "%.15g n'est pas un nombre entier, il ne s'écrit pas en %s" },
  { "%.15g is not the code of a letter (1 to 1114111)", "%.15g n'est pas le code d'une lettre (1 à 1114111)" },
  { "%.15g is too big for an exact number", "%.15g est trop grand pour un nombre exact" },
  { "%lld does not fit in an unsigned bigint (0 to 18446744073709551615)", "%lld ne tient pas dans un unsigned bigint (0 à 18446744073709551615)" },
  { "%llu does not fit in a bigint (-9223372036854775808 to 9223372036854775807)", "%llu ne tient pas dans un bigint (-9223372036854775808 à 9223372036854775807)" },
  { "%s %lld has %lld days, there is no day %lld", "%s %lld a %lld jours, il n'y a pas de jour %lld" },
  { "%s has %lld item%s, there is no item %lld", "%s a %lld élément%s, il n'y a pas d'élément %lld" },
  { "%s has %lld letter%s, there is no letter %lld", "%s a %lld lettre%s, il n'y a pas de lettre %lld" },
  { "%s has no key %s", "%s n'a pas de clé %s" },
  { "%s has no version for %s", "%s n'a pas de version pour %s" },
  { "%s holds an unknown action", "%s contient une action inconnue" },
  { "%s is empty", "%s est vide" },
  { "%s is empty, it has no average", "%s est vide : pas de moyenne" },
  { "%s is empty, it has no first item", "%s est vide : pas de premier élément" },
  { "%s is empty, it has no first letter", "%s est vide : pas de première lettre" },
  { "%s is empty, it has no last item", "%s est vide : pas de dernier élément" },
  { "%s is empty, it has no last letter", "%s est vide : pas de dernière lettre" },
  { "%s is empty, there is no item %lld", "%s est vide, il n'y a pas d'élément %lld" },
  { "%s is empty, there is nothing to pick", "%s est vide, il n'y a rien à prendre" },
  { "%s is empty: it has no letter", "%s est vide : pas de lettre" },
  { "%s is not in %s", "%s n'est pas dans %s" },
  { "%s is paused: it can never end (resume it first)", "%s est en pause : elle ne peut pas finir (reprends-la d'abord)" },
  { "%s was stopped: it has no result", "%s a été arrêtée : elle n'a pas de résultat" },
  { "\"%s\" does not fit in %s %s", "\"%s\" ne tient pas dans un %.0s%s" },
  { "\"%s\" does not fit in an unsigned bigint", "\"%s\" ne tient pas dans un unsigned bigint" },
  { "\"%s\" has more than 6 digits after the dot", "\"%s\" a plus de 6 chiffres après le point" },
  { "\"%s\" is a file, not a folder", "\"%s\" est un fichier, pas un dossier" },
  { "\"%s\" is a folder, not a file", "\"%s\" est un dossier, pas un fichier" },
  { "\"%s\" is locked: write \"unlock %s\" first", "\"%s\" est verrouillé : écris d'abord \"déverrouille %s\"" },
  { "\"%s\" is not a date and time: write it like \"2026-11-29 14:30\"", "\"%s\" n'est pas une date et une heure : écris-la comme \"2026-11-29 14:30\"" },
  { "\"%s\" is not a date: write it like \"2026-11-29\"", "\"%s\" n'est pas une date : écris-la comme \"2026-11-29\"" },
  { "\"%s\" is not a duration: each number needs a unit (y, mo, w, d, h, m, s, ms)", "\"%s\" n'est pas une durée : chaque nombre a besoin d'une unité (y, mo, w, d, h, m, s, ms)" },
  { "\"%s\" is not a duration: write it like \"2h 30m\" (y, mo, w, d, h, m, s, ms)", "\"%s\" n'est pas une durée : écris-la comme \"2h 30m\" (y, mo, w, d, h, m, s, ms)" },
  { "\"%s\" is not a duration: write it like \"2h 30m\"", "\"%s\" n'est pas une durée : écris-la comme \"2h 30m\"" },
  { "\"%s\" is not a number", "\"%s\" n'est pas un nombre" },
  { "\"%s\" is not a time: write it like \"14:30\" or \"14:30:15\"", "\"%s\" n'est pas une heure : écris-la comme \"14:30\" ou \"14:30:15\"" },
  { "\"%s\" is not a whole number", "\"%s\" n'est pas un nombre entier" },
  { "\"%s\" is not one letter", "\"%s\" n'est pas une seule lettre" },
  { "\"%s\" is not true or false", "\"%s\" n'est ni vrai ni faux" },
  { "\"%s\" is too big for %s %s", "\"%s\" est trop grand pour un %.0s%s" },
  { "\"%s\" stopped with an error", "\"%s\" s'est arrêté sur une erreur" },
  { "\"random a to b\" needs whole numbers", "\"hasard a à b\" demande des nombres entiers" },
  { "a Date counts whole days: to add hours or minutes, use a DateTime", "une Date compte des jours entiers : pour ajouter des heures ou des minutes, utilise une DateHeure" },
  { "a bigint power needs an exponent of 0 or more", "une puissance de bigint demande un exposant de 0 ou plus" },
  { "a month goes from 1 to 12, found %lld", "un mois va de 1 à 12, trouvé %lld" },
  { "a negative number has no square root, found %.15g", "un nombre négatif n'a pas de racine carrée, trouvé %.15g" },
  { "a part goes from a smaller position to a bigger one, found %lld to %lld", "une partie va d'une petite position à une plus grande, trouvé %lld à %lld" },
  { "a position must be a whole number, found %.15g", "une position doit être un nombre entier, trouvé %.15g" },
  { "a task cannot wait for itself", "une tâche ne peut pas s'attendre elle-même" },
  { "a timer needs a duration above zero", "une minuterie a besoin d'une durée plus grande que zéro" },
  { "an hour goes from 0 to 23, found %lld", "une heure va de 0 à 23, trouvé %lld" },
  { "cannot divide by zero", "impossible de diviser par zéro" },
  { "cannot find \"%s\"", "impossible de trouver \"%s\"" },
  { "cannot get \"%s\" (no answer, or an error page)", "impossible de récupérer \"%s\" (pas de réponse, ou une page d'erreur)" },
  { "cannot get \"%s\": the program curl is missing", "impossible de récupérer \"%s\" : le programme curl manque" },
  { "cannot keep %lld items", "impossible de garder %lld éléments" },
  { "cannot launch \"%s\"", "impossible de lancer \"%s\"" },
  { "cannot read \"%s\": %s", "impossible de lire \"%s\" : %s" },
  { "cannot take %lld items", "impossible de prendre %lld éléments" },
  { "cannot take %lld letters", "impossible de prendre %lld lettres" },
  { "cannot write in \"%s\": %s", "impossible d'écrire dans \"%s\" : %s" },
  { "minutes go from 0 to 59, found %lld", "les minutes vont de 0 à 59, trouvé %lld" },
  { "positions start at 1, found %lld", "les positions commencent à 1, trouvé %lld" },
  { "round to 0 to 15 digits after the dot, found %.15g", "on arrondit de 0 à 15 chiffres après le point, trouvé %.15g" },
  { "seconds go from 0 to 59, found %.15g", "les secondes vont de 0 à 59, trouvé %.15g" },
  { "the condition is false and no timer or task is running: it can never become true", "la condition est fausse et aucune minuterie ni tâche ne tourne : elle ne peut jamais devenir vraie" },
  { "the document has no field \"%s\"", "le document n'a pas de champ \"%s\"" },
  { "the factorial needs a whole number, 0 or more, found %.15g", "la factorielle demande un nombre entier, 0 ou plus, trouvé %.15g" },
  { "the folder \"%s\" does not exist", "le dossier \"%s\" n'existe pas" },
  { "the permission \"%s\" is not given here: write \"authorize %s\" before", "la permission \"%s\" n'est pas donnée ici : écris \"autorise %s\" avant" },
  { "the result is too big for a bigint (beyond 9223372036854775807)", "le résultat est trop grand pour un bigint (au-delà de 9223372036854775807)" },
  { "the result is too big for an exact number (beyond 9223372036854.775807)", "le résultat est trop grand pour un nombre exact (au-delà de 9223372036854.775807)" },
  { "the sum of %s is too big for a bigint", "la somme de %s est trop grande pour un bigint" },
  { "there is no item %s %s in %s", "il n'y a pas d'élément %s %s dans %s" },
  { "this JSON is not valid: something comes after the end, near \"%.10s\"", "ce JSON n'est pas valide : quelque chose vient après la fin, près de \"%.10s\"" },
  { "this number is too big for an exact number", "ce nombre est trop grand pour un nombre exact" },
  { "this part of the document is %s, it has no field \"%s\"", "cette partie du document est %s, elle n'a pas de champ \"%s\"" },
  { "this part of the document is %s, it has no fields", "cette partie du document est %s, elle n'a pas de champs" },
  { "this part of the document is %s, not a number", "cette partie du document est %s, pas un nombre" },
  { "this part of the document is %s, not true or false", "cette partie du document est %s, ni vrai ni faux" },
  { "this JSON has a text without its closing quote", "ce JSON a un texte sans son guillemet de fin" },
  { "this JSON is not valid: expected a key in quotes near \"%.10s\"", "ce JSON n'est pas valide : une clé entre guillemets est attendue près de \"%.10s\"" },
  { "this JSON is not valid: expected \":\" after the key \"%s\"", "ce JSON n'est pas valide : \":\" est attendu après la clé \"%s\"" },
  { "this JSON is not valid: expected \",\" or \"}\" near \"%.10s\"", "ce JSON n'est pas valide : \",\" ou \"}\" est attendu près de \"%.10s\"" },
  { "this JSON is not valid: expected \",\" or \"]\" near \"%.10s\"", "ce JSON n'est pas valide : \",\" ou \"]\" est attendu près de \"%.10s\"" },
  { "this JSON is not valid near \"%.10s\"", "ce JSON n'est pas valide près de \"%.10s\"" },
  // written by the generated code
  { "cannot use \"mod\" with zero", "impossible d'utiliser \"mod\" avec zéro" },
  { "the step of a range cannot be zero", "le pas d'une plage ne peut pas être zéro" },
  { "this unsigned bigint is too big for a calculation (beyond 9223372036854775807)", "cet unsigned bigint est trop grand pour un calcul (au-delà de 9223372036854775807)" },
  // the names of values in the messages
  { "the array", "le tableau" }, { "the map", "le dictionnaire" }, { "the text", "le texte" }, { "the value", "la valeur" },
  { "the file", "le fichier" }, { "the address", "l'adresse" }, { "the folder", "le dossier" }, { "the program", "le programme" },
  { "the task", "la tâche" }, { "the action", "l'action" }, { "the object", "l'objet" }, { "random", "hasard" },
  { "every", "tous_les" }, { "wait until", "attends jusqu_à" }, { "date", "date" },
  { "nothing", "rien" }, { "a number", "un nombre" }, { "a text", "un texte" }, { "true or false", "vrai ou faux" },
  { "a list", "une liste" }, { "a document", "un document" },
  { "-128 to 127", "-128 à 127" }, { "-32768 to 32767", "-32768 à 32767" },
  { "about -2.1 to 2.1 billion", "environ -2,1 à 2,1 milliards" }, { "about -9.2 to 9.2 billion billion", "environ -9,2 à 9,2 milliards de milliards" },
  { "0 to 255", "0 à 255" }, { "0 to 65535", "0 à 65535" }, { "0 to about 4.3 billion", "0 à environ 4,3 milliards" },
  { "0 to about 18.4 billion billion", "0 à environ 18,4 milliards de milliards" },
  { "after", "après" }, { "before", "avant" },
  // pause
  { "%s has no field \"%s\"\n", "%s n'a pas de champ \"%s\"\n" },
  { "the document has no field \"%s\"\n", "le document n'a pas de champ \"%s\"\n" },
  { "\".\" reads a field of an object or a document", "\".\" lit un champ d'un objet ou d'un document" },
  { "expected \"]\"", "\"]\" est attendu" },
  { "there is no item %s (%lld items)\n", "il n'y a pas d'élément %s (%lld éléments)\n" },
  { "there is no key %s\n", "il n'y a pas de clé %s\n" },
  { "\"[…]\" reads an item of an array or a map", "\"[…]\" lit un élément d'un tableau ou d'un dictionnaire" },
  { "program stopped", "programme arrêté" },
  { "a name (x, p.name, tab[2], ages[\"Ana\"]) or \"show …\": its value\n:vars: every variable\n:resume: go on\n:end_it: stop the program",
    "un nom (x, p.name, tab[2], ages[\"Ana\"]) ou \"montre …\" : sa valeur\n:vars : toutes les variables\n:resume : continuer\n:end_it : arrêter le programme" },
  { "no variable here", "aucune variable ici" },
  { "unknown variable \"%s\" here (:vars lists them; :resume goes on)\n", "variable \"%s\" inconnue ici (:vars les montre ; :resume continue)\n" },
  { "only names can be read here, like x, p.name or tab[2]\n", "on ne lit ici que des noms, comme x, p.name ou tab[2]\n" },
};

/** The French text of an English one, in a French program (the English one when there is none). */
static const char *tr(const char *english) {
  if (!french) return english;
  for (size_t i = 0; i < sizeof FRENCH_TEXTS / sizeof FRENCH_TEXTS[0]; i++) {
    if (strcmp(FRENCH_TEXTS[i][0], english) == 0) return FRENCH_TEXTS[i][1];
  }
  return english;
}

/** "Error at f, line L, column C: " → "Erreur dans f, ligne L, colonne C : "; "paused at f, line L"; "f, line L". */
static const char *french_where(const char *where) {
  if (!french) return where;
  const char *rest = where;
  const char *start = "";
  if (strncmp(rest, "Error at ", 9) == 0) { start = "Erreur dans "; rest += 9; }
  else if (strncmp(rest, "paused at ", 10) == 0) { start = "en pause dans "; rest += 10; }
  const char *line = strstr(rest, ", line ");
  if (!line) return where;
  const char *column = strstr(line, ", column ");
  char *out = NULL;
  if (column) {
    const char *after = column + 9;
    size_t digits = strspn(after, "0123456789");
    int colon = strncmp(after + digits, ": ", 2) == 0;
    asprintf(&out, "%s%.*s, ligne %.*s, colonne %.*s%s", start, (int)(line - rest), rest, (int)(column - line - 7), line + 7,
             (int)digits, after, colon ? " : " : after + digits);
  } else {
    asprintf(&out, "%s%.*s, ligne %s", start, (int)(line - rest), rest, line + 7);
  }
  return out;
}

/** A message written by the generated code ("cannot divide by zero", "check failed: …"), in French. */
static const char *french_message(const char *message) {
  if (!french) return message;
  if (strncmp(message, "check failed: ", 14) == 0) {
    char *out = NULL;
    asprintf(&out, "la vérification a échoué : %s", message + 14);
    return out;
  }
  static const char *GENERATED[] = { "cannot divide by zero", "cannot use \"mod\" with zero", "the step of a range cannot be zero",
    "this unsigned bigint is too big for a calculation (beyond 9223372036854775807)",
    "the result is too big for a bigint (beyond 9223372036854775807)" };
  for (size_t i = 0; i < sizeof GENERATED / sizeof GENERATED[0]; i++) {
    if (strcmp(GENERATED[i], message) == 0) return tr(message);
  }
  return message;
}

/** The name of a value in a message: a variable keeps its name, "the array" becomes "le tableau". */
static const char *french_name(const char *name) {
  static const char *NAMES[] = { "the array", "the map", "the text", "the value", "the file", "the address", "the folder",
    "the program", "the task", "the action", "the object", "random", "every", "wait until" };
  if (!french) return name;
  for (size_t i = 0; i < sizeof NAMES / sizeof NAMES[0]; i++) {
    if (strcmp(NAMES[i], name) == 0) return tr(name);
  }
  return name;
}

static const char *ctx_where(V ctx) { return str(ctx); }
static const char *ctx_name(V ctx) { const char *w = str(ctx); return french_name(w + strlen(w) + 1); }

// ---------- errors: try_it / if_wrong ----------

typedef struct Handler {
  jmp_buf jump;            // where to come back: filled by setjmp, in the generated code
  struct Handler *previous;
  int64_t tasks;           // how many timers / reactions were running when the try_it started
} Handler;

static int64_t tasks_running(void);
static void unwind_tasks(int64_t depth); // an error left the body of a timer or a reaction

static Handler *handlers = NULL;   // the try_it blocks waiting, innermost first
static const char *problem = "";    // the message of the last error, for "if_wrong with problem"
static const char *problem_where = "";

/** A try_it starts: returns the jmp_buf on which the generated code calls setjmp. */
void *pg_try_enter(void) {
  Handler *h = malloc(sizeof(Handler));
  if (!h) { fputs("Error: not enough memory\n", stderr); exit(1); }
  h->previous = handlers;
  h->tasks = tasks_running();
  handlers = h;
  return h->jump;
}

/** The try_it ended (normally, or by return / end_here / skip): it no longer waits. */
void pg_try_leave(void) {
  if (handlers) handlers = handlers->previous;
}

V pg_problem(void) { return (V)(uintptr_t)problem; }

/** An error: go back to the innermost try_it, or stop the program. */
void pg_raise(const char *where, const char *message) {
  where = french_where(where);
  message = french_message(message);
  problem = message;
  problem_where = where;
  if (handlers) {
    Handler *h = handlers;
    handlers = h->previous;
    unwind_tasks(h->tasks);
    longjmp(h->jump, 1);
  }
  fflush(stdout);
  fprintf(stderr, "%s%s\n", where, message);
  exit(1);
}

/** The error continues its way (if_wrong gave up, or there is no if_wrong). */
void pg_reraise(void) { pg_raise(problem_where, problem); }

/** hum: a warning, the program continues. Yellow when the terminal allows it. */
void pg_hum(const char *where_line, const char *message) {
  fflush(stdout);
  int color = isatty(2);
  fprintf(stderr, FR("%shum (%s): %s%s\n", "%shum (%s) : %s%s\n"), color ? "\x1b[33m" : "", french_where(where_line), message, color ? "\x1b[0m" : "");
}

// ---------- tests ----------

static int tests_passed = 0, tests_failed = 0;

void pg_test_passed(const char *name) {
  tests_passed++;
  printf("✓ %s\n", name);
}

void pg_test_failed(const char *name) {
  tests_failed++;
  printf(FR("✗ %s: %s\n", "✗ %s : %s\n"), name, problem);
}

int64_t pg_test_summary(void) {
  const char *s = tests_passed == 1 ? "" : "s";
  if (french && tests_failed == 0) printf("%d test%s réussi%s\n", tests_passed, s, s);
  else if (french) printf("%d test%s réussi%s, %d raté%s\n", tests_passed, s, s, tests_failed, tests_failed == 1 ? "" : "s");
  else if (tests_failed == 0) printf("%d test%s passed\n", tests_passed, tests_passed == 1 ? "" : "s");
  else printf("%d test%s passed, %d failed\n", tests_passed, tests_passed == 1 ? "" : "s", tests_failed);
  return tests_failed == 0 ? 0 : 1;
}

static void fail(V ctx, const char *format, ...) {
  char *message = NULL;
  va_list args;
  va_start(args, format);
  vasprintf(&message, tr(format), args);
  va_end(args);
  pg_raise(ctx_where(ctx), message);
  exit(1); // never reached
}

static void *reserve(size_t size) {
  void *p = malloc(size ? size : 1);
  if (!p) { fputs("Error: not enough memory\n", stderr); exit(1); }
  return p;
}

static char *copy_text(const char *s, size_t n) {
  char *out = gc_alloc(n + 1, 1); // a text: nothing to look at inside
  memcpy(out, s, n);
  out[n] = 0;
  return out;
}

/** Turns a Paragraph position (a double) into a whole number, checking it is one. */
static int64_t whole(V n, V ctx) {
  double x = num(n);
  int64_t i = (int64_t)x;
  if ((double)i != x) fail(ctx, "a position must be a whole number, found %.15g", x);
  return i;
}

// A "kind" can also be the address of a type description (arrays of arrays, v0.14).
#define IS_DESC(kind) ((uint64_t)(kind) > 4096)
static int equal(V a, V b, const TypeDesc *t);
static char *describe(V v, const TypeDesc *t, int quoted);

static int same(V a, V b, int64_t kind) {
  if (IS_DESC(kind)) return equal(a, b, (const TypeDesc *)(uintptr_t)kind);
  if (kind == KIND_TEXT || kind == KIND_LETTER) return strcmp(str(a), str(b)) == 0;
  if (kind == KIND_RAW || kind == KIND_INT64 || kind == KIND_UINT64 || kind == KIND_EXACT) return a == b;
  return num(a) == num(b);
}

static int compare(V a, V b, int64_t kind) {
  if (kind == KIND_TEXT || kind == KIND_LETTER) return strcmp(str(a), str(b));
  if (kind == KIND_RAW || kind == KIND_UINT64) return a < b ? -1 : a > b ? 1 : 0;
  if (kind == KIND_INT64 || kind == KIND_EXACT) return (int64_t)a < (int64_t)b ? -1 : (int64_t)a > (int64_t)b ? 1 : 0;
  double x = num(a), y = num(b);
  return x < y ? -1 : x > y ? 1 : 0;
}

/** A value written for people: 3.5, "Ana", 'a', true. `quoted` adds the quotes (inside arrays). */
static char *value_text(V v, int64_t kind, int quoted) {
  char *out = NULL;
  if (IS_DESC(kind)) return describe(v, (const TypeDesc *)(uintptr_t)kind, quoted);
  switch (kind) {
    case KIND_TEXT: asprintf(&out, quoted ? "\"%s\"" : "%s", str(v)); break;
    case KIND_LETTER: asprintf(&out, quoted ? "'%s'" : "%s", str(v)); break;
    case KIND_BOOL: asprintf(&out, "%s", num(v) != 0 ? FR("true", "vrai") : FR("false", "faux")); break;
    case KIND_INT64: asprintf(&out, "%lld", (long long)(int64_t)v); break;
    case KIND_UINT64: asprintf(&out, "%llu", (unsigned long long)v); break;
    case KIND_EXACT: return (char *)str(pg_exact_text(v));
    default: asprintf(&out, "%.15g", num(v));
  }
  return out;
}

// ---------- UTF-8: a text is a sequence of letters, a letter can take several bytes ----------

static int is_continuation(unsigned char c) { return (c & 0xC0) == 0x80; }

static int64_t letter_count(const char *s) {
  int64_t n = 0;
  for (; *s; s++) if (!is_continuation((unsigned char)*s)) n++;
  return n;
}

/** Byte offset of the letter at 0-based index `i` (or the end of the text). */
static size_t letter_offset(const char *s, int64_t i) {
  size_t b = 0;
  int64_t seen = -1;
  for (; s[b]; b++) {
    if (!is_continuation((unsigned char)s[b])) {
      seen++;
      if (seen == i) return b;
    }
  }
  return b;
}

// ---------- arrays ----------

static PgArray *new_array(int64_t capacity) {
  PgArray *a = reserve(sizeof(PgArray));
  a->length = 0;
  a->capacity = capacity < 4 ? 4 : capacity;
  a->items = reserve(sizeof(V) * a->capacity);
  return a;
}

static void grow(PgArray *a, int64_t needed) {
  if (needed <= a->capacity) return;
  while (a->capacity < needed) a->capacity *= 2;
  a->items = realloc(a->items, sizeof(V) * a->capacity);
  if (!a->items) { fputs("Error: not enough memory\n", stderr); exit(1); }
}

static void push(PgArray *a, V value) {
  grow(a, a->length + 1);
  a->items[a->length++] = value;
}

/** Checks a 1-based position and returns it 0-based. `extra` allows the position just after the end. */
static int64_t index_of(PgArray *a, V n, V ctx, int extra) {
  int64_t i = whole(n, ctx);
  if (i < 1) fail(ctx, "positions start at 1, found %lld", (long long)i);
  if (i > a->length + extra) {
    if (a->length == 0) fail(ctx, "%s is empty, there is no item %lld", ctx_name(ctx), (long long)i);
    fail(ctx, "%s has %lld item%s, there is no item %lld", ctx_name(ctx), (long long)a->length, a->length == 1 ? "" : "s", (long long)i);
  }
  return i - 1;
}

V pg_array_new(void) { return from_ptr(new_array(4)); }

V pg_array_push(V a, V value) { push(arr(a), value); return a; }

V pg_array_copy(V a) {
  PgArray *src = arr(a);
  PgArray *out = new_array(src->length);
  memcpy(out->items, src->items, sizeof(V) * src->length);
  out->length = src->length;
  return from_ptr(out);
}

V pg_array_size(V a) { return from_num((double)arr(a)->length); }
V pg_array_is_empty(V a) { return from_num(arr(a)->length == 0 ? 1 : 0); }
V pg_array_item(V a, V n) { return arr(a)->items[(int64_t)num(n) - 1]; }

V pg_array_get(V a, V n, V ctx) { return arr(a)->items[index_of(arr(a), n, ctx, 0)]; }

void pg_array_set(V a, V n, V value, V ctx) { arr(a)->items[index_of(arr(a), n, ctx, 0)] = value; }

V pg_array_slice(V a, V from, V to, V ctx) {
  PgArray *src = arr(a);
  // an empty part: t[k to k - 1], from just after the end at most (v1.7) — "what comes after position k - 1"
  int64_t f = whole(from, ctx), l = whole(to, ctx);
  if (l == f - 1 && f >= 1 && f <= src->length + 1) return from_ptr(new_array(4));
  int64_t i = index_of(src, from, ctx, 0), j = index_of(src, to, ctx, 0);
  if (j < i) fail(ctx, "a part goes from a smaller position to a bigger one, found %lld to %lld", (long long)i + 1, (long long)j + 1);
  PgArray *out = new_array(j - i + 1);
  for (int64_t k = i; k <= j; k++) push(out, src->items[k]);
  return from_ptr(out);
}

V pg_array_first(V a, V ctx) {
  if (arr(a)->length == 0) fail(ctx, "%s is empty, it has no first item", ctx_name(ctx));
  return arr(a)->items[0];
}

V pg_array_last(V a, V ctx) {
  if (arr(a)->length == 0) fail(ctx, "%s is empty, it has no last item", ctx_name(ctx));
  return arr(a)->items[arr(a)->length - 1];
}

/** The `count` first (from_end = 0) or last (from_end = 1) items. Flags and kinds are plain whole numbers. */
V pg_array_first_n(V a, V count, V from_end, V ctx) {
  PgArray *src = arr(a);
  int64_t n = whole(count, ctx);
  if (n < 0) fail(ctx, "cannot take %lld items", (long long)n);
  if (n > src->length) n = src->length;
  PgArray *out = new_array(n);
  int64_t start = from_end ? src->length - n : 0;
  for (int64_t k = start; k < start + n; k++) push(out, src->items[k]);
  return from_ptr(out);
}

V pg_array_position(V a, V value, V kind) {
  PgArray *src = arr(a);
  for (int64_t k = 0; k < src->length; k++) if (same(src->items[k], value, (int64_t)kind)) return from_num((double)(k + 1));
  return from_num(0);
}

V pg_array_contains(V a, V value, V kind) { return from_num(num(pg_array_position(a, value, kind)) > 0 ? 1 : 0); }

void pg_array_insert(V a, V value, V n, V ctx) {
  PgArray *dst = arr(a);
  int64_t i = index_of(dst, n, ctx, 1);
  grow(dst, dst->length + 1);
  memmove(dst->items + i + 1, dst->items + i, sizeof(V) * (dst->length - i));
  dst->items[i] = value;
  dst->length++;
}

void pg_array_extend(V a, V other) {
  PgArray *dst = arr(a), *src = arr(other);
  int64_t n = src->length; // read first: `a` and `other` may be the same array
  grow(dst, dst->length + n);
  memmove(dst->items + dst->length, src->items, sizeof(V) * n);
  dst->length += n;
}

V pg_array_concat(V a, V b) {
  V out = pg_array_copy(a);
  pg_array_extend(out, b);
  return out;
}

void pg_array_remove_value(V a, V value, V kind, V all, V ctx) {
  PgArray *dst = arr(a);
  int64_t kept = 0, removed = 0;
  for (int64_t k = 0; k < dst->length; k++) {
    if ((all || removed == 0) && same(dst->items[k], value, (int64_t)kind)) {
      removed++;
      continue;
    }
    dst->items[kept++] = dst->items[k];
  }
  if (removed == 0 && !all) {
    char *shown = value_text(value, (int64_t)kind, 1);
    fail(ctx, "%s is not in %s", shown, ctx_name(ctx));
  }
  dst->length = kept;
}

/** Removes the items from position `from` to `to` (1-based, included) and returns them. */
V pg_array_cut(V a, V from, V to, V ctx) {
  PgArray *dst = arr(a);
  int64_t i = index_of(dst, from, ctx, 0), j = index_of(dst, to, ctx, 0);
  if (j < i) fail(ctx, "a part goes from a smaller position to a bigger one, found %lld to %lld", (long long)i + 1, (long long)j + 1);
  PgArray *out = new_array(j - i + 1);
  for (int64_t k = i; k <= j; k++) push(out, dst->items[k]);
  memmove(dst->items + i, dst->items + j + 1, sizeof(V) * (dst->length - j - 1));
  dst->length -= j - i + 1;
  return from_ptr(out);
}

V pg_array_cut_one(V a, V n, V ctx) {
  PgArray *dst = arr(a);
  int64_t i = index_of(dst, n, ctx, 0);
  V item = dst->items[i];
  memmove(dst->items + i, dst->items + i + 1, sizeof(V) * (dst->length - i - 1));
  dst->length--;
  return item;
}

void pg_array_clear(V a) { arr(a)->length = 0; }

void pg_array_replace(V a, V old_value, V new_value, V kind, V all, V ctx) {
  PgArray *dst = arr(a);
  int64_t replaced = 0;
  for (int64_t k = 0; k < dst->length; k++) {
    if (same(dst->items[k], old_value, (int64_t)kind)) {
      dst->items[k] = new_value;
      replaced++;
      if (!all) break;
    }
  }
  if (replaced == 0 && !all) {
    char *shown = value_text(old_value, (int64_t)kind, 1);
    fail(ctx, "%s is not in %s", shown, ctx_name(ctx));
  }
}

void pg_array_truncate(V a, V count, V ctx) {
  int64_t n = whole(count, ctx);
  if (n < 0) fail(ctx, "cannot keep %lld items", (long long)n);
  if (n < arr(a)->length) arr(a)->length = n;
}

static int64_t sort_kind;
static int sort_descending;
/**
 * A merge sort of 64-bit values: equal items keep their order ("stable"). Written here because
 * mergesort() exists on macOS but not on Linux (v0.17+).
 */
static void stable_sort(V *items, int64_t n, int (*cmp)(const void *, const void *)) {
  if (n < 2) return;
  V *tmp = malloc(sizeof(V) * (size_t)n);
  for (int64_t width = 1; width < n; width *= 2) {
    for (int64_t lo = 0; lo < n; lo += 2 * width) {
      int64_t mid = lo + width < n ? lo + width : n, hi = lo + 2 * width < n ? lo + 2 * width : n;
      int64_t i = lo, j = mid, k = lo;
      while (i < mid && j < hi) tmp[k++] = cmp(&items[j], &items[i]) < 0 ? items[j++] : items[i++];
      while (i < mid) tmp[k++] = items[i++];
      while (j < hi) tmp[k++] = items[j++];
    }
    memcpy(items, tmp, sizeof(V) * (size_t)n);
  }
}

static int sort_compare(const void *x, const void *y) {
  int c = compare(*(const V *)x, *(const V *)y, sort_kind);
  return sort_descending ? -c : c;
}

void pg_array_sort(V a, V kind, V descending) {
  sort_kind = (int64_t)kind;
  sort_descending = descending != 0;
  // keeps equal items in their order (a "stable" sort)
  stable_sort(arr(a)->items, arr(a)->length, sort_compare);
}

void pg_array_reverse(V a) {
  PgArray *dst = arr(a);
  for (int64_t i = 0, j = dst->length - 1; i < j; i++, j--) {
    V t = dst->items[i];
    dst->items[i] = dst->items[j];
    dst->items[j] = t;
  }
}

V pg_array_sorted(V a, V kind, V descending) {
  V out = pg_array_copy(a);
  pg_array_sort(out, kind, descending);
  return out;
}

V pg_array_reversed(V a) {
  V out = pg_array_copy(a);
  pg_array_reverse(out);
  return out;
}

V pg_array_unique(V a, V kind) {
  PgArray *src = arr(a);
  PgArray *out = new_array(src->length);
  for (int64_t k = 0; k < src->length; k++) {
    if (num(pg_array_contains(from_ptr(out), src->items[k], kind)) == 0) push(out, src->items[k]);
  }
  return from_ptr(out);
}

V pg_array_sum(V a, V kind, V ctx) {
  if (kind == KIND_INT64 || kind == KIND_EXACT || kind == KIND_UINT64) {
    // 64-bit integers: an exact sum, or an error if it is too big
    int64_t total = 0;
    for (int64_t k = 0; k < arr(a)->length; k++) {
      if (__builtin_add_overflow(total, (int64_t)arr(a)->items[k], &total)) fail(ctx, "the sum of %s is too big for a bigint", ctx_name(ctx));
    }
    return (V)total;
  }
  double total = 0;
  for (int64_t k = 0; k < arr(a)->length; k++) total += num(arr(a)->items[k]);
  return from_num(total);
}

V pg_array_average(V a, V kind, V ctx) {
  if (arr(a)->length == 0) fail(ctx, "%s is empty, it has no average", ctx_name(ctx));
  if (kind == KIND_INT64 || kind == KIND_EXACT || kind == KIND_UINT64) {
    long double total = 0;
    for (int64_t k = 0; k < arr(a)->length; k++) total += kind == KIND_UINT64 ? (long double)arr(a)->items[k] : (long double)(int64_t)arr(a)->items[k];
    if (kind == KIND_EXACT) total /= 1000000.0L;
    return from_num((double)(total / (long double)arr(a)->length));
  }
  return from_num(num(pg_array_sum(a, kind, ctx)) / (double)arr(a)->length);
}

/** top (biggest = 1) or bottom (biggest = 0): one item when count < 0, otherwise an array of `count` items. */
V pg_array_top(V a, V count, V biggest, V kind, V ctx) {
  V sorted = pg_array_copy(a);
  pg_array_sort(sorted, kind, biggest);
  if (num(count) < 0) {
    if (arr(sorted)->length == 0) fail(ctx, "%s is empty", ctx_name(ctx));
    return arr(sorted)->items[0];
  }
  return pg_array_first_n(sorted, count, 0, ctx);
}

/** Writes a text at `at` (and its end mark), and gives where the next text goes: joining stays linear. */
static char *put_text(char *at, const char *s) {
  size_t n = strlen(s);
  memcpy(at, s, n + 1);
  return at + n;
}

V pg_array_join(V a, V separator, V kind) {
  PgArray *src = arr(a);
  size_t total = 1, sep = strlen(str(separator));
  char **parts = reserve(sizeof(char *) * (src->length ? src->length : 1));
  for (int64_t k = 0; k < src->length; k++) {
    parts[k] = value_text(src->items[k], (int64_t)kind, 0);
    total += strlen(parts[k]) + (k ? sep : 0);
  }
  char *out = reserve(total);
  out[0] = 0;
  char *end = out + strlen(out);
  for (int64_t k = 0; k < src->length; k++) {
    if (k) end = put_text(end, str(separator));
    end = put_text(end, parts[k]);
  }
  return from_str(out);
}

V pg_array_equal(V a, V b, V kind) {
  PgArray *x = arr(a), *y = arr(b);
  if (x->length != y->length) return from_num(0);
  for (int64_t k = 0; k < x->length; k++) if (!same(x->items[k], y->items[k], (int64_t)kind)) return from_num(0);
  return from_num(1);
}

V pg_array_to_text(V a, V kind) {
  PgArray *src = arr(a);
  size_t total = 3;
  char **parts = reserve(sizeof(char *) * (src->length ? src->length : 1));
  for (int64_t k = 0; k < src->length; k++) {
    parts[k] = value_text(src->items[k], (int64_t)kind, 1);
    total += strlen(parts[k]) + 2;
  }
  char *out = reserve(total);
  strcpy(out, "[");
  char *end = out + strlen(out);
  for (int64_t k = 0; k < src->length; k++) {
    if (k) end = put_text(end, ", ");
    end = put_text(end, parts[k]);
  }
  end = put_text(end, "]");
  return from_str(out);
}

// ---------- texts as sequences of letters ----------

V pg_text_size(V t) { return from_num((double)letter_count(str(t))); }
V pg_text_is_empty(V t) { return from_num(str(t)[0] == 0 ? 1 : 0); }

static int64_t text_index(const char *s, V n, V ctx) {
  int64_t i = whole(n, ctx), size = letter_count(s);
  if (i < 1) fail(ctx, "positions start at 1, found %lld", (long long)i);
  if (i > size) fail(ctx, "%s has %lld letter%s, there is no letter %lld", ctx_name(ctx), (long long)size, size == 1 ? "" : "s", (long long)i);
  return i - 1;
}

static V letters(const char *s, int64_t from, int64_t to_excluded) {
  size_t a = letter_offset(s, from), b = letter_offset(s, to_excluded);
  return from_str(copy_text(s + a, b - a));
}

V pg_text_letter_at(V t, V n) { int64_t i = (int64_t)num(n) - 1; return letters(str(t), i, i + 1); }

V pg_text_pick(V t, V n, V ctx) { int64_t i = text_index(str(t), n, ctx); return letters(str(t), i, i + 1); }

V pg_text_slice(V t, V from, V to, V ctx) {
  // an empty part: s[k to k - 1], from just after the end at most (v1.7)
  int64_t f = whole(from, ctx), l = whole(to, ctx);
  if (l == f - 1 && f >= 1 && f <= letter_count(str(t)) + 1) return from_str("");
  int64_t i = text_index(str(t), from, ctx), j = text_index(str(t), to, ctx);
  if (j < i) fail(ctx, "a part goes from a smaller position to a bigger one, found %lld to %lld", (long long)i + 1, (long long)j + 1);
  return letters(str(t), i, j + 1);
}

V pg_text_first(V t, V ctx) {
  if (!str(t)[0]) fail(ctx, "%s is empty, it has no first letter", ctx_name(ctx));
  return letters(str(t), 0, 1);
}

V pg_text_last(V t, V ctx) {
  int64_t n = letter_count(str(t));
  if (n == 0) fail(ctx, "%s is empty, it has no last letter", ctx_name(ctx));
  return letters(str(t), n - 1, n);
}

V pg_text_first_n(V t, V count, V from_end, V ctx) {
  int64_t n = whole(count, ctx), size = letter_count(str(t));
  if (n < 0) fail(ctx, "cannot take %lld letters", (long long)n);
  if (n > size) n = size;
  return from_end ? letters(str(t), size - n, size) : letters(str(t), 0, n);
}

V pg_text_contains(V t, V part) { return from_num(strstr(str(t), str(part)) ? 1 : 0); }

V pg_text_position(V t, V part) {
  const char *found = strstr(str(t), str(part));
  if (!found) return from_num(0);
  return from_num((double)(letter_count(copy_text(str(t), (size_t)(found - str(t)))) + 1));
}

V pg_text_split(V t, V separator) {
  const char *s = str(t), *sep = str(separator);
  PgArray *out = new_array(4);
  size_t n = strlen(sep);
  if (n == 0) {
    // one letter after the other, in one pass (a letter is 1 to 4 bytes in UTF-8)
    size_t at = 0;
    while (s[at]) {
      size_t next = letter_offset(s + at, 1);
      push(out, from_str(copy_text(s + at, next)));
      at += next;
    }
    return from_ptr(out);
  }
  const char *start = s, *found;
  while ((found = strstr(start, sep))) {
    push(out, from_str(copy_text(start, (size_t)(found - start))));
    start = found + n;
  }
  push(out, from_str(copy_text(start, strlen(start))));
  return from_ptr(out);
}

// ---------- maps ----------

static int64_t key_index(PgMap *m, V key, int64_t kind) {
  for (int64_t k = 0; k < m->length; k++) if (same(m->keys[k], key, kind)) return k;
  return -1;
}

V pg_map_new(void) {
  PgMap *m = reserve(sizeof(PgMap));
  m->length = 0;
  m->capacity = 4;
  m->keys = reserve(sizeof(V) * 4);
  m->values = reserve(sizeof(V) * 4);
  return from_ptr(m);
}

V pg_map_put(V m, V key, V value, V key_kind) {
  PgMap *dst = map(m);
  int64_t k = key_index(dst, key, (int64_t)key_kind);
  if (k >= 0) {
    dst->values[k] = value;
    return m;
  }
  if (dst->length == dst->capacity) {
    dst->capacity *= 2;
    dst->keys = realloc(dst->keys, sizeof(V) * dst->capacity);
    dst->values = realloc(dst->values, sizeof(V) * dst->capacity);
  }
  dst->keys[dst->length] = key;
  dst->values[dst->length] = value;
  dst->length++;
  return m;
}

V pg_map_get(V m, V key, V key_kind, V ctx) {
  int64_t k = key_index(map(m), key, (int64_t)key_kind);
  if (k < 0) {
    char *shown = value_text(key, (int64_t)key_kind, 1);
    fail(ctx, "%s has no key %s", ctx_name(ctx), shown);
  }
  return map(m)->values[k];
}

V pg_map_contains(V m, V key, V key_kind) { return from_num(key_index(map(m), key, (int64_t)key_kind) >= 0 ? 1 : 0); }

void pg_map_remove(V m, V key, V key_kind, V ctx) {
  PgMap *dst = map(m);
  int64_t k = key_index(dst, key, (int64_t)key_kind);
  if (k < 0) {
    char *shown = value_text(key, (int64_t)key_kind, 1);
    fail(ctx, "%s has no key %s", ctx_name(ctx), shown);
  }
  memmove(dst->keys + k, dst->keys + k + 1, sizeof(V) * (dst->length - k - 1));
  memmove(dst->values + k, dst->values + k + 1, sizeof(V) * (dst->length - k - 1));
  dst->length--;
}

V pg_map_size(V m) { return from_num((double)map(m)->length); }
V pg_map_is_empty(V m) { return from_num(map(m)->length == 0 ? 1 : 0); }

V pg_map_keys(V m) {
  PgArray *out = new_array(map(m)->length);
  for (int64_t k = 0; k < map(m)->length; k++) push(out, map(m)->keys[k]);
  return from_ptr(out);
}

V pg_map_values(V m) {
  PgArray *out = new_array(map(m)->length);
  for (int64_t k = 0; k < map(m)->length; k++) push(out, map(m)->values[k]);
  return from_ptr(out);
}

V pg_map_copy(V m) {
  PgMap *src = map(m);
  PgMap *out = reserve(sizeof(PgMap));
  out->length = src->length;
  out->capacity = src->capacity;
  out->keys = reserve(sizeof(V) * src->capacity);
  out->values = reserve(sizeof(V) * src->capacity);
  memcpy(out->keys, src->keys, sizeof(V) * src->length);
  memcpy(out->values, src->values, sizeof(V) * src->length);
  return from_ptr(out);
}

V pg_map_to_text(V m, V key_kind, V value_kind) {
  PgMap *src = map(m);
  size_t total = 3;
  char **parts = reserve(sizeof(char *) * (src->length ? src->length : 1));
  for (int64_t k = 0; k < src->length; k++) {
    char *key = value_text(src->keys[k], (int64_t)key_kind, 1);
    char *value = value_text(src->values[k], (int64_t)value_kind, 1);
    asprintf(&parts[k], "%s: %s", key, value);
    total += strlen(parts[k]) + 2;
  }
  char *out = reserve(total);
  strcpy(out, "{");
  char *end = out + strlen(out);
  for (int64_t k = 0; k < src->length; k++) {
    if (k) end = put_text(end, ", ");
    end = put_text(end, parts[k]);
  }
  end = put_text(end, "}");
  return from_str(out);
}

// ---------- objects (v0.9) ----------
// An object is a block of fields, 8 bytes each, in the order of the class (parent fields first).

V pg_object_new(V count, V klass) {
  V *fields = calloc((size_t)count + 1, sizeof(V));
  if (!fields) { fputs("Error: not enough memory\n", stderr); exit(1); }
  fields[0] = klass; // what this object really is
  return from_ptr(fields);
}

/** copy of x, unlink x: a new object of the same class (not locked), with the same fields. */
V pg_object_copy(V object) {
  const ClassDesc *c = class_of(object);
  V out = pg_object_new((V)c->count, from_ptr((void *)c));
  memcpy((V *)(uintptr_t)out + 1, (V *)(uintptr_t)object + 1, sizeof(V) * (size_t)c->count);
  return out;
}

static V field(V object, int64_t i) { return ((V *)(uintptr_t)object)[i]; }

// ---------- nothing and boxes (v0.15) ----------
#define NOTHING ((V)0x7FF4DEAD00000000ull)   // a NaN no calculation makes, and that no address can be

typedef struct PgBox {
  const TypeDesc *type;   // what is inside
  V value;
} PgBox;

/** A value of a union of several types ("int or text"): it remembers its type. */
V pg_box(V value, V type) {
  if (value == NOTHING) return NOTHING;
  PgBox *b = malloc(sizeof(PgBox));
  b->type = (const TypeDesc *)(uintptr_t)type;
  b->value = value;
  return from_ptr(b);
}

/** x is int: is there an int in the box? */
V pg_box_is(V v, V type) {
  if (v == NOTHING) return from_num(0);
  return from_num(((const PgBox *)(uintptr_t)v)->type == (const TypeDesc *)(uintptr_t)type ? 1 : 0);
}

/** Writes any value, following its type description. `quoted` puts quotes around texts. */
static char *describe(V v, const TypeDesc *t, int quoted) {
  char *out = NULL;
  switch (t->kind) {
    case TYPE_TEXT: return value_text(v, KIND_TEXT, quoted);
    case TYPE_LETTER: return value_text(v, KIND_LETTER, quoted);
    case TYPE_BOOL: return value_text(v, KIND_BOOL, quoted);
    case TYPE_CHOICE: {
      const char **names = (const char **)t->a;
      int64_t i = (int64_t)num(v);
      asprintf(&out, "%s", names[i]);
      return out;
    }
    case 21: { // a box: { type, value } (v0.15)
      if (v == NOTHING) return value_text(from_str(FR("nothing", "rien")), KIND_TEXT, 0);
      const PgBox *b = (const PgBox *)(uintptr_t)v;
      return describe(b->value, b->type, quoted);
    }
    case 22: // T or nothing
      if (v == NOTHING) return value_text(from_str(FR("nothing", "rien")), KIND_TEXT, 0);
      return describe(v, (const TypeDesc *)t->a, quoted);
    case 23: // nothing
      return value_text(from_str(FR("nothing", "rien")), KIND_TEXT, 0);
    case 27: { // a task (v1.4)
      static const char *JOB_STATES[] = { "running", "done", "stopped", "paused" };
      static const char *JOB_STATES_FR[] = { "en cours", "finie", "arrêtée", "en pause" };
      char *out = NULL;
      asprintf(&out, "Task(%s)", (french ? JOB_STATES_FR : JOB_STATES)[((const PgJob *)(uintptr_t)v)->state]);
      return out;
    }
    case 26: // an action (v1.1)
      return value_text(from_str("an action"), KIND_TEXT, 0);
    case 19: // TYPE_TIMER
    case 20: // TYPE_REACTION
      return task_text(v);
    case 17: // TYPE_FILE
    case 18: // TYPE_FOLDER
      return value_text(v, KIND_TEXT, quoted);
    case TYPE_EXACT: return (char *)str(pg_exact_text(v));
    case 24: return value_text(v, KIND_INT64, quoted);   // bigint (v0.17)
    case 25: return value_text(v, KIND_UINT64, quoted);  // unsigned bigint
    case TYPE_FLOAT: return (char *)str(pg_float_text(v));
    case TYPE_DATE: return date_text(num(v));
    case TYPE_TIME: return time_text(num(v));
    case TYPE_DATETIME: return datetime_text(num(v));
    case TYPE_DURATION: return duration_text(v);
    case TYPE_DOCUMENT: {
      char *t = doc_text((struct PgDoc *)(uintptr_t)v);
      if (quoted && doc_tag(v) == 2) return value_text(from_str(t), KIND_TEXT, 1);
      return t;
    }
    case TYPE_LIST:
    case TYPE_SET:
    case TYPE_ARRAY: {
      PgArray *a = arr(v);
      size_t total = 3 + 5;
      char **parts = reserve(sizeof(char *) * (a->length ? a->length : 1));
      for (int64_t k = 0; k < a->length; k++) {
        parts[k] = describe(a->items[k], (const TypeDesc *)t->a, 1);
        total += strlen(parts[k]) + 2;
      }
      out = reserve(total);
      strcpy(out, t->kind == TYPE_LIST ? "List(" : t->kind == TYPE_SET ? "Set(" : "[");
      char *end = out + strlen(out);
      for (int64_t k = 0; k < a->length; k++) {
        if (k) end = put_text(end, ", ");
        end = put_text(end, parts[k]);
      }
      end = put_text(end, t->kind == TYPE_ARRAY ? "]" : ")");
      return out;
    }
    case TYPE_MAP: {
      PgMap *m = map(v);
      size_t total = 3;
      char **parts = reserve(sizeof(char *) * (m->length ? m->length : 1));
      for (int64_t k = 0; k < m->length; k++) {
        char *key = describe(m->keys[k], (const TypeDesc *)t->a, 1);
        char *value = describe(m->values[k], (const TypeDesc *)t->b, 1);
        asprintf(&parts[k], "%s: %s", key, value);
        total += strlen(parts[k]) + 2;
      }
      out = reserve(total);
      strcpy(out, "{");
      char *end = out + strlen(out);
      for (int64_t k = 0; k < m->length; k++) {
        if (k) end = put_text(end, ", ");
        end = put_text(end, parts[k]);
      }
      end = put_text(end, "}");
      return out;
    }
    case TYPE_OBJECT: {
      const ClassDesc *c = class_of(v); // what the object really is (a Student shown as a Person)
      size_t total = strlen(c->name) + 3;
      char **parts = reserve(sizeof(char *) * (c->count ? c->count : 1));
      for (int64_t k = 0; k < c->count; k++) {
        if (!c->names[k]) { parts[k] = NULL; continue; } // a private field is not shown
        char *value = describe(field(v, k + 1), c->types[k], 1);
        asprintf(&parts[k], "%s: %s", c->names[k], value);
        total += strlen(parts[k]) + 2;
      }
      out = reserve(total);
      strcpy(out, c->name);
      char *end = out + strlen(out);
      end = put_text(end, "(");
      int first = 1;
      for (int64_t k = 0; k < c->count; k++) {
        if (!parts[k]) continue;
        if (!first) end = put_text(end, ", ");
        end = put_text(end, parts[k]);
        first = 0;
      }
      end = put_text(end, ")");
      return out;
    }
    default:
      return value_text(v, KIND_NUMBER, quoted);
  }
}

V pg_value_to_text(V v, V type) { return from_str(describe(v, (const TypeDesc *)(uintptr_t)type, 0)); }

/** Compares two values by content, following their type description. */
static int equal(V a, V b, const TypeDesc *t) {
  switch (t->kind) {
    case TYPE_TEXT:
    case TYPE_LETTER:
    case 17:
    case 18: return strcmp(str(a), str(b)) == 0;
    case 21: { // two boxes: same type and same value
      if (a == NOTHING || b == NOTHING) return a == b;
      const PgBox *x = (const PgBox *)(uintptr_t)a, *y = (const PgBox *)(uintptr_t)b;
      return x->type == y->type && equal(x->value, y->value, x->type);
    }
    case 22:
      if (a == NOTHING || b == NOTHING) return a == b;
      return equal(a, b, (const TypeDesc *)t->a);
    case 23: return 1;
    case TYPE_EXACT:
    case 24:
    case 25: return a == b; // 64-bit integers
    case TYPE_DOCUMENT: return doc_equal((struct PgDoc *)(uintptr_t)a, (struct PgDoc *)(uintptr_t)b);
    case TYPE_DURATION: return duration_total(a) == duration_total(b);
    case TYPE_LIST:
    case TYPE_SET:
    case TYPE_ARRAY: {
      PgArray *x = arr(a), *y = arr(b);
      if (x->length != y->length) return 0;
      for (int64_t k = 0; k < x->length; k++) if (!equal(x->items[k], y->items[k], (const TypeDesc *)t->a)) return 0;
      return 1;
    }
    case TYPE_MAP: {
      PgMap *x = map(a), *y = map(b);
      if (x->length != y->length) return 0;
      for (int64_t k = 0; k < x->length; k++) {
        if (!equal(x->keys[k], y->keys[k], (const TypeDesc *)t->a)) return 0;
        if (!equal(x->values[k], y->values[k], (const TypeDesc *)t->b)) return 0;
      }
      return 1;
    }
    case TYPE_OBJECT: {
      if (a == b) return 1;
      const ClassDesc *c = class_of(a);
      if (c != class_of(b)) return 0;
      for (int64_t k = 0; k < c->count; k++) if (!equal(field(a, k + 1), field(b, k + 1), c->types[k])) return 0;
      return 1;
    }
    default: return num(a) == num(b);
  }
}

V pg_value_equal(V a, V b, V type) { return from_num(equal(a, b, (const TypeDesc *)(uintptr_t)type) ? 1 : 0); }

/** @a : where an object lives, written in hexadecimal. */
V pg_address_text(V v) {
  char *out = NULL;
  asprintf(&out, "@%llx", (unsigned long long)v);
  return from_str(out);
}

// ---------- sorting objects by a field (sort … by, sorted of … by, top … by) ----------

static int64_t sort_field;
static int sort_by_compare(const void *x, const void *y) {
  int c = compare(field(*(const V *)x, sort_field), field(*(const V *)y, sort_field), sort_kind);
  return sort_descending ? -c : c;
}

void pg_array_sort_by(V a, V field_index, V kind, V descending) {
  sort_field = (int64_t)field_index;
  sort_kind = (int64_t)kind;
  sort_descending = descending != 0;
  stable_sort(arr(a)->items, arr(a)->length, sort_by_compare);
}

V pg_array_sorted_by(V a, V field_index, V kind, V descending) {
  V out = pg_array_copy(a);
  pg_array_sort_by(out, field_index, kind, descending);
  return out;
}

V pg_array_top_by(V a, V count, V biggest, V field_index, V kind, V ctx) {
  V sorted = pg_array_sorted_by(a, field_index, kind, biggest);
  if (num(count) < 0) {
    if (arr(sorted)->length == 0) fail(ctx, "%s is empty", ctx_name(ctx));
    return arr(sorted)->items[0];
  }
  return pg_array_first_n(sorted, count, 0, ctx);
}

// ---------- dates and durations (v0.10) ----------
// A Date is a number of days since 1970-01-01, a Time a number of seconds since midnight,
// a DateTime a number of seconds since 1970-01-01 00:00 (no time zone). They never change:
// d + 3 days gives a new date. A Duration counts months (calendar) and seconds (everything else).

typedef struct {
  int64_t months;
  double seconds;
} PgDuration;

static const char *MONTH_NAMES[] = { "January", "February", "March", "April", "May", "June", "July",
  "August", "September", "October", "November", "December" };
static const char *DAY_NAMES[] = { "Thursday", "Friday", "Saturday", "Sunday", "Monday", "Tuesday", "Wednesday" };
static const char *MONTH_NAMES_FR[] = { "janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre",
  "octobre", "novembre", "décembre" };
static const char *DAY_NAMES_FR[] = { "jeudi", "vendredi", "samedi", "dimanche", "lundi", "mardi", "mercredi" };
#define MONTH_NAME(m) ((french ? MONTH_NAMES_FR : MONTH_NAMES)[(m) - 1])

// Howard Hinnant's algorithms: days since 1970-01-01 <-> year, month, day (proleptic Gregorian calendar).
static int64_t days_from_civil(int64_t y, int64_t m, int64_t d) {
  y -= m <= 2;
  int64_t era = (y >= 0 ? y : y - 399) / 400;
  int64_t yoe = y - era * 400;
  int64_t doy = (153 * (m + (m > 2 ? -3 : 9)) + 2) / 5 + d - 1;
  int64_t doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
  return era * 146097 + doe - 719468;
}

static void civil_from_days(int64_t z, int64_t *y, int64_t *m, int64_t *d) {
  z += 719468;
  int64_t era = (z >= 0 ? z : z - 146096) / 146097;
  int64_t doe = z - era * 146097;
  int64_t yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
  int64_t doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
  int64_t mp = (5 * doy + 2) / 153;
  *d = doy - (153 * mp + 2) / 5 + 1;
  *m = mp + (mp < 10 ? 3 : -9);
  *y = yoe + era * 400 + (*m <= 2);
}

static int is_leap(int64_t y) { return (y % 4 == 0 && y % 100 != 0) || y % 400 == 0; }
static int64_t month_days(int64_t y, int64_t m) {
  static const int64_t days[] = { 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31 };
  return m == 2 && is_leap(y) ? 29 : days[m - 1];
}

static int64_t check_date(int64_t y, int64_t m, int64_t d, V ctx) {
  if (m < 1 || m > 12) fail(ctx, "a month goes from 1 to 12, found %lld", (long long)m);
  if (d < 1 || d > month_days(y, m)) fail(ctx, "%s %lld has %lld days, there is no day %lld", MONTH_NAME(m), (long long)y, (long long)month_days(y, m), (long long)d);
  return days_from_civil(y, m, d);
}

V pg_date_new(V y, V m, V d, V ctx) { return from_num((double)check_date((int64_t)num(y), (int64_t)num(m), (int64_t)num(d), ctx)); }

V pg_date_parse(V text, V ctx) {
  long long y, m, d;
  char extra;
  if (sscanf(str(text), "%lld-%lld-%lld%c", &y, &m, &d, &extra) != 3) fail(ctx, "\"%s\" is not a date: write it like \"2026-11-29\"", str(text));
  return from_num((double)check_date(y, m, d, ctx));
}

static double check_time(int64_t h, int64_t m, double s, V ctx) {
  if (h < 0 || h > 23) fail(ctx, "an hour goes from 0 to 23, found %lld", (long long)h);
  if (m < 0 || m > 59) fail(ctx, "minutes go from 0 to 59, found %lld", (long long)m);
  if (s < 0 || s >= 60) fail(ctx, "seconds go from 0 to 59, found %.15g", s);
  return (double)(h * 3600 + m * 60) + s;
}

V pg_time_new(V h, V m, V s, V ctx) { return from_num(check_time((int64_t)num(h), (int64_t)num(m), num(s), ctx)); }

V pg_time_parse(V text, V ctx) {
  long long h, m;
  double s = 0;
  int n = sscanf(str(text), "%lld:%lld:%lf", &h, &m, &s);
  if (n < 2) fail(ctx, "\"%s\" is not a time: write it like \"14:30\" or \"14:30:15\"", str(text));
  return from_num(check_time(h, m, s, ctx));
}

V pg_datetime_parse(V text, V ctx) {
  long long y, mo, d, h, mi;
  double s = 0;
  int n = sscanf(str(text), "%lld-%lld-%lld %lld:%lld:%lf", &y, &mo, &d, &h, &mi, &s);
  if (n < 5) fail(ctx, "\"%s\" is not a date and time: write it like \"2026-11-29 14:30\"", str(text));
  return from_num((double)check_date(y, mo, d, ctx) * 86400 + check_time(h, mi, s, ctx));
}

V pg_datetime_new(V date, V time) { return from_num(num(date) * 86400 + num(time)); }

static V new_duration(int64_t months, double seconds) {
  PgDuration *p = reserve(sizeof(PgDuration));
  p->months = months;
  p->seconds = seconds;
  return from_ptr(p);
}
static PgDuration *dur(V v) { return (PgDuration *)(uintptr_t)v; }

// units: 0 milliseconds, 1 seconds, 2 minutes, 3 hours, 4 days, 5 weeks, 6 months, 7 years
static const double UNIT_SECONDS[] = { 0.001, 1, 60, 3600, 86400, 604800 };

V pg_duration_unit(V amount, V unit) {
  double a = num(amount);
  int64_t u = (int64_t)unit;
  if (u == 6 || u == 7) {
    if (a != (double)(int64_t)a) {
      fputs("Error: a number of months or years must be whole\n", stderr);
      exit(1);
    }
    return new_duration((int64_t)a * (u == 7 ? 12 : 1), 0);
  }
  return new_duration(0, a * UNIT_SECONDS[u]);
}

V pg_duration_parse(V text, V ctx) {
  const char *s = str(text);
  int64_t months = 0;
  double seconds = 0;
  int parts = 0;
  while (*s) {
    while (*s == ' ') s++;
    if (!*s) break;
    char *end;
    double n = strtod(s, &end);
    if (end == s) fail(ctx, "\"%s\" is not a duration: write it like \"2h 30m\" (y, mo, w, d, h, m, s, ms)", str(text));
    s = end;
    if (!strncmp(s, "ms", 2)) { seconds += n / 1000; s += 2; }
    else if (!strncmp(s, "mo", 2)) { months += (int64_t)n; s += 2; }
    else if (*s == 'y') { months += (int64_t)n * 12; s++; }
    else if (*s == 'w') { seconds += n * 604800; s++; }
    else if (*s == 'd') { seconds += n * 86400; s++; }
    else if (*s == 'h') { seconds += n * 3600; s++; }
    else if (*s == 'm') { seconds += n * 60; s++; }
    else if (*s == 's') { seconds += n; s++; }
    else fail(ctx, "\"%s\" is not a duration: each number needs a unit (y, mo, w, d, h, m, s, ms)", str(text));
    parts++;
  }
  if (!parts) fail(ctx, "\"%s\" is not a duration: write it like \"2h 30m\"", str(text));
  return new_duration(months, seconds);
}

V pg_duration_add(V a, V b, V sign) {
  double k = sign ? -1 : 1;
  return new_duration(dur(a)->months + (int64_t)k * dur(b)->months, dur(a)->seconds + k * dur(b)->seconds);
}

V pg_duration_scale(V d, V factor) {
  double f = num(factor);
  return new_duration((int64_t)((double)dur(d)->months * f), dur(d)->seconds * f);
}

/** For comparing durations: a month counts as its average length. */
static double duration_total(V d) { return (double)dur(d)->months * 2629746.0 + dur(d)->seconds; }

V pg_duration_compare(V a, V b) {
  double x = duration_total(a), y = duration_total(b);
  return from_num(x < y ? -1 : x > y ? 1 : 0);
}

static int64_t add_months_to_days(int64_t days, int64_t months) {
  int64_t y, m, d;
  civil_from_days(days, &y, &m, &d);
  int64_t total = y * 12 + (m - 1) + months;
  int64_t ny = total >= 0 ? total / 12 : (total - 11) / 12;
  int64_t nm = total - ny * 12 + 1;
  int64_t last = month_days(ny, nm);
  return days_from_civil(ny, nm, d > last ? last : d); // January 31 + 1 month = the last day of February
}

V pg_date_add(V date, V duration, V sign, V ctx) {
  PgDuration *p = dur(duration);
  int64_t k = sign ? -1 : 1;
  double whole_days = p->seconds / 86400;
  if (whole_days != (double)(int64_t)whole_days) fail(ctx, "a Date counts whole days: to add hours or minutes, use a DateTime");
  int64_t days = add_months_to_days((int64_t)num(date), k * p->months);
  return from_num((double)(days + k * (int64_t)whole_days));
}

V pg_datetime_add(V datetime, V duration, V sign) {
  PgDuration *p = dur(duration);
  int64_t k = sign ? -1 : 1;
  double t = num(datetime);
  int64_t days = (int64_t)(t / 86400);
  if ((double)days * 86400 > t) days--;
  double within = t - (double)days * 86400;
  days = add_months_to_days(days, k * p->months);
  return from_num((double)days * 86400 + within + (double)k * p->seconds);
}

V pg_time_add(V time, V duration, V sign) {
  double t = fmod(num(time) + (sign ? -1 : 1) * dur(duration)->seconds, 86400);
  if (t < 0) t += 86400;
  return from_num(t);
}

/** a - b for two dates (in days), times or date-times (in seconds): a Duration. */
V pg_moment_diff(V a, V b, V is_date) {
  double diff = num(a) - num(b);
  return new_duration(0, is_date ? diff * 86400 : diff);
}

/** days between a and b (b - a), in the given unit (units as above, months and years by the calendar). */
V pg_between(V a, V b, V unit, V is_date) {
  double x = num(a), y = num(b);
  int64_t u = (int64_t)unit;
  if (u == 6 || u == 7) {
    int64_t ya, ma, da, yb, mb, db;
    int64_t daysA = is_date ? (int64_t)x : (int64_t)(x / 86400), daysB = is_date ? (int64_t)y : (int64_t)(y / 86400);
    civil_from_days(daysA, &ya, &ma, &da);
    civil_from_days(daysB, &yb, &mb, &db);
    int64_t months = (yb - ya) * 12 + (mb - ma) - (db < da ? 1 : 0);
    return from_num((double)(u == 7 ? months / 12 : months));
  }
  double seconds = is_date ? (y - x) * 86400 : y - x;
  double result = seconds / UNIT_SECONDS[u];
  return from_num(is_date && u >= 4 ? (double)(int64_t)result : result);
}

// fields: 0 year, 1 month, 2 day, 3 weekday (text), 4 hour, 5 minute, 6 second, 7 date, 8 time
V pg_moment_field(V v, V field, V kind) {
  // kind: 0 Date, 1 Time, 2 DateTime
  double t = num(v);
  int64_t days = 0;
  double within = 0;
  if (kind == 0) days = (int64_t)t;
  if (kind == 1) within = t;
  if (kind == 2) {
    days = (int64_t)(t / 86400);
    if ((double)days * 86400 > t) days--;
    within = t - (double)days * 86400;
  }
  int64_t y, m, d;
  civil_from_days(days, &y, &m, &d);
  switch ((int64_t)field) {
    case 0: return from_num((double)y);
    case 1: return from_num((double)m);
    case 2: return from_num((double)d);
    case 3: return from_str((french ? DAY_NAMES_FR : DAY_NAMES)[((days % 7) + 7) % 7]);
    case 4: return from_num((double)((int64_t)within / 3600));
    case 5: return from_num((double)(((int64_t)within % 3600) / 60));
    case 6: return from_num(within - (double)((int64_t)within / 60 * 60));
    case 7: return from_num((double)days);
    default: return from_num(within);
  }
}

/** Total length of a duration in a unit (months count as their average length). */
V pg_duration_field(V d, V unit) {
  int64_t u = (int64_t)unit;
  if (u == 6) return from_num((double)dur(d)->months + dur(d)->seconds / 2629746.0);
  if (u == 7) return from_num(((double)dur(d)->months + dur(d)->seconds / 2629746.0) / 12);
  return from_num(duration_total(d) / UNIT_SECONDS[u]);
}

static char *date_text(double days) {
  int64_t y, m, d;
  civil_from_days((int64_t)days, &y, &m, &d);
  char *out = NULL;
  if (french) asprintf(&out, "%lld %s %lld", (long long)d, MONTH_NAME(m), (long long)y);
  else asprintf(&out, "%s %lld, %lld", MONTH_NAMES[m - 1], (long long)d, (long long)y);
  return out;
}

static char *time_text(double t) {
  int64_t s = (int64_t)t;
  double frac = t - (double)s;
  char *out = NULL;
  if (s % 60 == 0 && frac == 0) asprintf(&out, "%02lld:%02lld", (long long)(s / 3600), (long long)(s % 3600 / 60));
  else asprintf(&out, "%02lld:%02lld:%02lld", (long long)(s / 3600), (long long)(s % 3600 / 60), (long long)(s % 60));
  return out;
}

static char *datetime_text(double t) {
  int64_t days = (int64_t)(t / 86400);
  if ((double)days * 86400 > t) days--;
  char *out = NULL;
  asprintf(&out, "%s %s", date_text((double)days), time_text(t - (double)days * 86400));
  return out;
}

static char *duration_text(V v) {
  PgDuration *p = dur(v);
  char buffer[256] = "";
  char part[64];
  int64_t years = p->months / 12, months = p->months % 12;
  double rest = p->seconds;
  int negative = rest < 0;
  if (negative) rest = -rest;
  int64_t days = (int64_t)(rest / 86400); rest -= (double)days * 86400;
  int64_t hours = (int64_t)(rest / 3600); rest -= (double)hours * 3600;
  int64_t minutes = (int64_t)(rest / 60); rest -= (double)minutes * 60;
  int64_t secs = (int64_t)rest;
  double ms = (rest - (double)secs) * 1000;
  if (years) { snprintf(part, sizeof part, "%lldy ", (long long)years); strcat(buffer, part); }
  if (months) { snprintf(part, sizeof part, "%lldmo ", (long long)months); strcat(buffer, part); }
  if (days) { snprintf(part, sizeof part, "%lldd ", (long long)days); strcat(buffer, part); }
  if (hours) { snprintf(part, sizeof part, "%lldh ", (long long)hours); strcat(buffer, part); }
  if (minutes) { snprintf(part, sizeof part, "%lldm ", (long long)minutes); strcat(buffer, part); }
  if (secs) { snprintf(part, sizeof part, "%llds ", (long long)secs); strcat(buffer, part); }
  if (ms >= 0.5) { snprintf(part, sizeof part, "%.0fms ", ms); strcat(buffer, part); }
  size_t n = strlen(buffer);
  if (n == 0) return copy_text("0s", 2);
  buffer[n - 1] = 0;
  char *out = NULL;
  asprintf(&out, "%s%s", negative ? "-" : "", buffer);
  return out;
}

// ---------- documents (v0.10): free data, nested, like JSON ----------

enum { DOC_NULL = 0, DOC_NUMBER = 1, DOC_TEXT = 2, DOC_BOOL = 3, DOC_ARRAY = 4, DOC_OBJECT = 5 };

typedef struct PgDoc {
  int64_t tag;
  V value;                 // number, text, bool
  int64_t length, capacity;
  char **keys;             // object
  struct PgDoc **items;    // object values, or array items
} PgDoc;

static PgDoc *doc(V v) { return (PgDoc *)(uintptr_t)v; }
static int64_t doc_tag(V v) { return doc(v)->tag; }

static PgDoc *new_doc(int64_t tag) {
  PgDoc *d = calloc(1, sizeof(PgDoc));
  if (!d) { fputs("Error: not enough memory\n", stderr); exit(1); }
  d->tag = tag;
  return d;
}

static void doc_push(PgDoc *d, const char *key, PgDoc *item) {
  if (d->length == d->capacity) {
    d->capacity = d->capacity ? d->capacity * 2 : 4;
    d->items = realloc(d->items, sizeof(PgDoc *) * d->capacity);
    if (d->tag == DOC_OBJECT) d->keys = realloc(d->keys, sizeof(char *) * d->capacity);
  }
  if (d->tag == DOC_OBJECT) d->keys[d->length] = (char *)key;
  d->items[d->length++] = item;
}

static int64_t doc_find(PgDoc *d, const char *key) {
  for (int64_t k = 0; k < d->length; k++) if (strcmp(d->keys[k], key) == 0) return k;
  return -1;
}

static const char *DOC_TAG_NAMES[] = { "nothing", "a number", "a text", "true or false", "a list", "a document" };

V pg_doc_new(void) { return from_ptr(new_doc(DOC_OBJECT)); }

/** doc.key: the inner document. With `create`, a missing key becomes an empty document. */
V pg_doc_child(V d, V key, V create, V ctx) {
  PgDoc *p = doc(d);
  if (p->tag != DOC_OBJECT) fail(ctx, "this part of the document is %s, it has no field \"%s\"", tr(DOC_TAG_NAMES[p->tag]), str(key));
  int64_t k = doc_find(p, str(key));
  if (k >= 0) return from_ptr(p->items[k]);
  if (!create) fail(ctx, "the document has no field \"%s\"", str(key));
  PgDoc *child = new_doc(DOC_OBJECT);
  doc_push(p, str(key), child);
  return from_ptr(child);
}

/** A Paragraph value as a document leaf. kind: 0 number, 1 text, 2 letter, 3 bool, 5 document, 6 array (aux = item kind). */
static PgDoc *doc_from(V value, int64_t kind, int64_t aux) {
  if (kind == 5) return doc(value);
  if (kind == 6) {
    PgDoc *a = new_doc(DOC_ARRAY);
    for (int64_t k = 0; k < arr(value)->length; k++) doc_push(a, NULL, doc_from(arr(value)->items[k], aux, 0));
    return a;
  }
  PgDoc *leaf = new_doc(kind == 0 ? DOC_NUMBER : kind == 3 ? DOC_BOOL : DOC_TEXT);
  leaf->value = value;
  return leaf;
}

void pg_doc_set(V d, V key, V value, V kind, V aux, V ctx) {
  PgDoc *p = doc(d);
  if (p->tag != DOC_OBJECT) fail(ctx, "this part of the document is %s, it has no fields", tr(DOC_TAG_NAMES[p->tag]));
  PgDoc *item = doc_from(value, (int64_t)kind, (int64_t)aux);
  int64_t k = doc_find(p, str(key));
  if (k >= 0) p->items[k] = item;
  else doc_push(p, copy_text(str(key), strlen(str(key))), item);
}

V pg_doc_contains(V d, V key) { return from_num(doc(d)->tag == DOC_OBJECT && doc_find(doc(d), str(key)) >= 0 ? 1 : 0); }
V pg_doc_size(V d) { return from_num((double)doc(d)->length); }

V pg_doc_keys(V d) {
  PgArray *out = new_array(doc(d)->length);
  if (doc(d)->tag == DOC_OBJECT) for (int64_t k = 0; k < doc(d)->length; k++) push(out, from_str(doc(d)->keys[k]));
  return from_ptr(out);
}

static void json_text(PgDoc *d, char **out, size_t *len, size_t *cap);
static void append(char **out, size_t *len, size_t *cap, const char *s) {
  size_t n = strlen(s);
  if (*len + n + 1 > *cap) {
    while (*len + n + 1 > *cap) *cap = *cap ? *cap * 2 : 64;
    *out = realloc(*out, *cap);
  }
  memcpy(*out + *len, s, n + 1);
  *len += n;
}

static void json_string(const char *s, char **out, size_t *len, size_t *cap) {
  append(out, len, cap, "\"");
  char one[8];
  for (; *s; s++) {
    if (*s == '"') append(out, len, cap, "\\\"");
    else if (*s == '\\') append(out, len, cap, "\\\\");
    else if (*s == '\n') append(out, len, cap, "\\n");
    else if (*s == '\t') append(out, len, cap, "\\t");
    else { one[0] = *s; one[1] = 0; append(out, len, cap, one); }
  }
  append(out, len, cap, "\"");
}

static void json_text(PgDoc *d, char **out, size_t *len, size_t *cap) {
  char number[64];
  switch (d->tag) {
    case DOC_NUMBER: snprintf(number, sizeof number, "%.15g", num(d->value)); append(out, len, cap, number); break;
    case DOC_TEXT: json_string(str(d->value), out, len, cap); break;
    case DOC_BOOL: append(out, len, cap, num(d->value) != 0 ? "true" : "false"); break;
    case DOC_ARRAY:
      append(out, len, cap, "[");
      for (int64_t k = 0; k < d->length; k++) {
        if (k) append(out, len, cap, ", ");
        json_text(d->items[k], out, len, cap);
      }
      append(out, len, cap, "]");
      break;
    case DOC_OBJECT:
      append(out, len, cap, "{");
      for (int64_t k = 0; k < d->length; k++) {
        if (k) append(out, len, cap, ", ");
        json_string(d->keys[k], out, len, cap);
        append(out, len, cap, ": ");
        json_text(d->items[k], out, len, cap);
      }
      append(out, len, cap, "}");
      break;
    default: append(out, len, cap, "null");
  }
}

/** A document as text: a lone text is written as it is, everything else in JSON. */
static char *doc_text(struct PgDoc *d) {
  if (d->tag == DOC_TEXT) return (char *)str(d->value);
  char *out = NULL;
  size_t len = 0, cap = 0;
  json_text(d, &out, &len, &cap);
  return out;
}

V pg_doc_text(V d) { return from_str(doc_text(doc(d))); }

/** doc as int / decimal / text / bool. target: 0 number, 1 text, 3 bool, 4 whole number */
V pg_doc_as(V d, V target, V ctx) {
  PgDoc *p = doc(d);
  switch ((int64_t)target) {
    case 1: return from_str(doc_text(p));
    case 3:
      if (p->tag != DOC_BOOL) fail(ctx, "this part of the document is %s, not true or false", tr(DOC_TAG_NAMES[p->tag]));
      return p->value;
    default:
      if (p->tag != DOC_NUMBER) fail(ctx, "this part of the document is %s, not a number", tr(DOC_TAG_NAMES[p->tag]));
      if (target == 4) return from_num((double)(int64_t)num(p->value));
      return p->value;
  }
}

static int doc_equal(struct PgDoc *a, struct PgDoc *b) {
  if (a->tag != b->tag) return 0;
  switch (a->tag) {
    case DOC_NUMBER:
    case DOC_BOOL: return num(a->value) == num(b->value);
    case DOC_TEXT: return strcmp(str(a->value), str(b->value)) == 0;
    case DOC_ARRAY:
    case DOC_OBJECT:
      if (a->length != b->length) return 0;
      for (int64_t k = 0; k < a->length; k++) {
        if (a->tag == DOC_OBJECT && strcmp(a->keys[k], b->keys[k]) != 0) return 0;
        if (!doc_equal(a->items[k], b->items[k])) return 0;
      }
      return 1;
    default: return 1;
  }
}

// --- reading JSON ---

typedef struct { const char *s; V ctx; } Reader;

static void skip_spaces(Reader *r) { while (*r->s == ' ' || *r->s == '\n' || *r->s == '\t' || *r->s == '\r') r->s++; }

static PgDoc *json_value(Reader *r);

static char *json_read_string(Reader *r) {
  r->s++; // "
  size_t cap = 16, len = 0;
  char *out = reserve(cap);
  while (*r->s && *r->s != '"') {
    char c = *r->s++;
    if (c == '\\') {
      char e = *r->s++;
      c = e == 'n' ? '\n' : e == 't' ? '\t' : e == 'r' ? '\r' : e == 'b' ? '\b' : e == 'f' ? '\f' : e;
      if (e == 'u') {
        unsigned code = 0;
        for (int k = 0; k < 4 && *r->s; k++) {
          char h = *r->s++;
          code = code * 16 + (unsigned)(h >= 'a' ? h - 'a' + 10 : h >= 'A' ? h - 'A' + 10 : h - '0');
        }
        char utf8[4];
        int n = 0;
        if (code < 0x80) utf8[n++] = (char)code;
        else if (code < 0x800) { utf8[n++] = (char)(0xC0 | (code >> 6)); utf8[n++] = (char)(0x80 | (code & 0x3F)); }
        else { utf8[n++] = (char)(0xE0 | (code >> 12)); utf8[n++] = (char)(0x80 | ((code >> 6) & 0x3F)); utf8[n++] = (char)(0x80 | (code & 0x3F)); }
        for (int k = 0; k < n; k++) {
          if (len + 2 > cap) out = realloc(out, cap *= 2);
          out[len++] = utf8[k];
        }
        continue;
      }
    }
    if (len + 2 > cap) out = realloc(out, cap *= 2);
    out[len++] = c;
  }
  if (*r->s != '"') fail(r->ctx, "this JSON has a text without its closing quote");
  r->s++;
  out[len] = 0;
  return out;
}

static PgDoc *json_value(Reader *r) {
  skip_spaces(r);
  char c = *r->s;
  if (c == '{') {
    r->s++;
    PgDoc *d = new_doc(DOC_OBJECT);
    skip_spaces(r);
    if (*r->s == '}') { r->s++; return d; }
    while (1) {
      skip_spaces(r);
      if (*r->s != '"') fail(r->ctx, "this JSON is not valid: expected a key in quotes near \"%.10s\"", r->s);
      char *key = json_read_string(r);
      skip_spaces(r);
      if (*r->s != ':') fail(r->ctx, "this JSON is not valid: expected \":\" after the key \"%s\"", key);
      r->s++;
      doc_push(d, key, json_value(r));
      skip_spaces(r);
      if (*r->s == ',') { r->s++; continue; }
      if (*r->s == '}') { r->s++; return d; }
      fail(r->ctx, "this JSON is not valid: expected \",\" or \"}\" near \"%.10s\"", r->s);
    }
  }
  if (c == '[') {
    r->s++;
    PgDoc *d = new_doc(DOC_ARRAY);
    skip_spaces(r);
    if (*r->s == ']') { r->s++; return d; }
    while (1) {
      doc_push(d, NULL, json_value(r));
      skip_spaces(r);
      if (*r->s == ',') { r->s++; continue; }
      if (*r->s == ']') { r->s++; return d; }
      fail(r->ctx, "this JSON is not valid: expected \",\" or \"]\" near \"%.10s\"", r->s);
    }
  }
  if (c == '"') {
    PgDoc *d = new_doc(DOC_TEXT);
    d->value = from_str(json_read_string(r));
    return d;
  }
  if (!strncmp(r->s, "true", 4) || !strncmp(r->s, "false", 5)) {
    PgDoc *d = new_doc(DOC_BOOL);
    d->value = from_num(*r->s == 't' ? 1 : 0);
    r->s += *r->s == 't' ? 4 : 5;
    return d;
  }
  if (!strncmp(r->s, "null", 4)) { r->s += 4; return new_doc(DOC_NULL); }
  char *end;
  double n = strtod(r->s, &end);
  if (end == r->s) fail(r->ctx, "this JSON is not valid near \"%.10s\"", r->s);
  r->s = end;
  PgDoc *d = new_doc(DOC_NUMBER);
  d->value = from_num(n);
  return d;
}

V pg_doc_parse(V text, V ctx) {
  Reader r = { str(text), ctx };
  PgDoc *d = json_value(&r);
  skip_spaces(&r);
  if (*r.s) fail(ctx, "this JSON is not valid: something comes after the end, near \"%.10s\"", r.s);
  return from_ptr(d);
}

// ---------- lists and sets (v0.10): shared arrays ----------

V pg_set_add(V a, V value, V kind) {
  if (num(pg_array_contains(a, value, kind)) == 0) push(arr(a), value);
  return a;
}

void pg_set_extend(V a, V other, V kind) {
  PgArray *src = arr(other);
  int64_t n = src->length;
  for (int64_t k = 0; k < n; k++) pg_set_add(a, src->items[k], kind);
}

// ---------- conversions with "as" (v0.10) ----------

V pg_text_as_number(V text, V whole, V ctx) {
  const char *s = str(text);
  char *end;
  while (*s == ' ') s++;
  double n = strtod(s, &end);
  while (*end == ' ') end++;
  if (end == s || *end) fail(ctx, "\"%s\" is not a number", str(text));
  if (whole && n != (double)(int64_t)n) fail(ctx, "\"%s\" is not a whole number", str(text));
  return from_num(n);
}

V pg_text_as_bool(V text, V ctx) {
  if (!strcmp(str(text), "true")) return from_num(1);
  if (!strcmp(str(text), "false")) return from_num(0);
  if (french && !strcmp(str(text), "vrai")) return from_num(1);
  if (french && !strcmp(str(text), "faux")) return from_num(0);
  fail(ctx, "\"%s\" is not true or false", str(text));
  return 0;
}

V pg_text_as_letter(V text, V ctx) {
  if (letter_count(str(text)) != 1) fail(ctx, "\"%s\" is not one letter", str(text));
  return text;
}

// ---------- numbers (v0.11) ----------

// whole types: 0 tinyint, 1 smallint, 2 int, 3 bigint, 4 unsigned tinyint, 5 unsigned smallint, 6 unsigned int, 7 unsigned bigint
static const char *WHOLE_NAMES[] = { "tinyint", "smallint", "int", "bigint", "unsigned tinyint", "unsigned smallint", "unsigned int", "unsigned bigint" };
static const double WHOLE_MIN[] = { -128, -32768, -2147483648.0, -9223372036854775808.0, 0, 0, 0, 0 };
static const double WHOLE_MAX[] = { 127, 32767, 2147483647.0, 9223372036854775807.0, 255, 65535, 4294967295.0, 18446744073709551615.0 };
static const char *WHOLE_RANGES[] = { "-128 to 127", "-32768 to 32767", "about -2.1 to 2.1 billion", "about -9.2 to 9.2 billion billion",
  "0 to 255", "0 to 65535", "0 to about 4.3 billion", "0 to about 18.4 billion billion" };

/** A value stored in a whole type: it must be whole and fit. */
V pg_check_whole(V value, V type, V ctx) {
  double x = num(value);
  int64_t t = (int64_t)type;
  if (x != floor(x)) fail(ctx, "%.15g is not a whole number, it cannot go in %s %s", x, t == 2 ? "an" : "a", WHOLE_NAMES[t]);
  if (x < WHOLE_MIN[t] || x > WHOLE_MAX[t]) {
    fail(ctx, "%.15g does not fit in %s %s (%s)", x, (t == 2 || t >= 4) ? "an" : "a", WHOLE_NAMES[t], tr(WHOLE_RANGES[t]));
  }
  return value;
}

V pg_to_float(V value) { return from_num((double)(float)num(value)); }

V pg_float_text(V value) {
  char *out = NULL;
  asprintf(&out, "%.7g", num(value));
  return from_str(out);
}

// exact: a number of millionths, kept in a double (exact up to about 9 billion)
#define EXACT_SCALE 1000000.0

V pg_exact_text(V value) {
  // v0.17: the millionths are a 64-bit integer
  int64_t scaled = (int64_t)value;
  int negative = scaled < 0;
  uint64_t a = negative ? (uint64_t)0 - (uint64_t)scaled : (uint64_t)scaled;
  unsigned long long whole = a / 1000000u, frac = a % 1000000u;
  char *out = NULL;
  if (frac == 0) asprintf(&out, "%s%llu", negative ? "-" : "", whole);
  else {
    char digits[8];
    snprintf(digits, sizeof digits, "%06llu", frac);
    int n = 6;
    while (n > 0 && digits[n - 1] == '0') digits[--n] = 0;
    asprintf(&out, "%s%llu.%s", negative ? "-" : "", whole, digits);
  }
  return from_str(out);
}

V pg_factorial(V n, V ctx) {
  double x = num(n);
  if (x < 0 || x != floor(x)) fail(ctx, "the factorial needs a whole number, 0 or more, found %.15g", x);
  double r = 1;
  for (int64_t k = 2; k <= (int64_t)x; k++) r *= (double)k;
  return from_num(r);
}

V pg_root(V x, V ctx) {
  if (num(x) < 0) fail(ctx, "a negative number has no square root, found %.15g", num(x));
  return from_num(sqrt(num(x)));
}

V pg_round_to(V x, V digits, V ctx) {
  double d = num(digits);
  if (d < 0 || d != floor(d) || d > 15) fail(ctx, "round to 0 to 15 digits after the dot, found %.15g", d);
  double p = pow(10, d);
  return from_num(round(num(x) * p) / p);
}

/** 255 as hex → "FF", as binary → "11111111" */
V pg_base_text(V x, V base, V ctx) {
  double v = num(x);
  if (v != floor(v)) fail(ctx, "%.15g is not a whole number, it has no %s writing", v, base == 2 ? "binary" : "hexadecimal");
  int negative = v < 0;
  unsigned long long n = (unsigned long long)fabs(v);
  char buffer[80];
  int i = 79;
  buffer[i] = 0;
  if (n == 0) buffer[--i] = '0';
  while (n) {
    int d = (int)(n % base);
    buffer[--i] = (char)(d < 10 ? '0' + d : 'A' + d - 10);
    n /= base;
  }
  if (negative) buffer[--i] = '-';
  return from_str(copy_text(buffer + i, strlen(buffer + i)));
}

// ---------- random (v0.11) ----------

static int random_ready = 0;
static void random_init(void) {
  if (!random_ready) {
    // PG_RANDOM_SEED (v0.18): the same "random" numbers each time (the shell replays a session)
    const char *seed = getenv("PG_RANDOM_SEED");
    srandom(seed ? (unsigned)strtoul(seed, NULL, 10) : (unsigned)time(NULL) ^ (unsigned)getpid());
    random_ready = 1;
  }
}

V pg_random_between(V a, V b, V ctx) {
  random_init();
  double x = num(a), y = num(b);
  if (x != floor(x) || y != floor(y)) fail(ctx, "\"random a to b\" needs whole numbers");
  if (y < x) { double t = x; x = y; y = t; }
  return from_num(x + (double)(random() % ((long)(y - x) + 1)));
}

V pg_random_decimal(void) {
  random_init();
  return from_num((double)random() / 2147483648.0);
}

V pg_random_item(V a, V ctx) {
  random_init();
  if (arr(a)->length == 0) fail(ctx, "%s is empty, there is nothing to pick", ctx_name(ctx));
  return arr(a)->items[random() % arr(a)->length];
}

void pg_shuffle(V a) {
  random_init();
  PgArray *p = arr(a);
  for (int64_t i = p->length - 1; i > 0; i--) {
    int64_t j = random() % (i + 1);
    V t = p->items[i];
    p->items[i] = p->items[j];
    p->items[j] = t;
  }
}

// ---------- waiting (v0.11) ----------

static void wait_with_timers(double seconds); // v0.13: timers run while the program waits
static void job_wait(double wake);
static double clock_now(void);
static PgJob *current_job;

void pg_wait(V duration) {
  double s = duration_total(duration);
  if (current_job) {
    job_wait(clock_now() + (s > 0 ? s : 0)); // a task waits: the others run (v1.4)
    return;
  }
  if (s <= 0) return;
  wait_with_timers(s);
}

// ---------- text tools (v0.11) ----------

static V map_ascii(V t, int mode) {
  // mode 0 upper, 1 lower; letters outside ASCII are kept as they are
  const char *s = str(t);
  char *out = copy_text(s, strlen(s));
  for (char *c = out; *c; c++) {
    if (mode == 0 && *c >= 'a' && *c <= 'z') *c = (char)(*c - 32);
    if (mode == 1 && *c >= 'A' && *c <= 'Z') *c = (char)(*c + 32);
  }
  return from_str(out);
}

V pg_text_upper(V t) { return map_ascii(t, 0); }
V pg_text_lower(V t) { return map_ascii(t, 1); }

V pg_text_capitalize(V t) {
  const char *s = str(t);
  char *out = copy_text(s, strlen(s));
  if (out[0] >= 'a' && out[0] <= 'z') out[0] = (char)(out[0] - 32);
  return from_str(out);
}

V pg_text_trim(V t) {
  const char *s = str(t);
  while (*s == ' ' || *s == '\t' || *s == '\n' || *s == '\r') s++;
  size_t n = strlen(s);
  while (n > 0 && (s[n - 1] == ' ' || s[n - 1] == '\t' || s[n - 1] == '\n' || s[n - 1] == '\r')) n--;
  return from_str(copy_text(s, n));
}

V pg_text_starts_with(V t, V part) { return from_num(strncmp(str(t), str(part), strlen(str(part))) == 0 ? 1 : 0); }

V pg_text_ends_with(V t, V part) {
  size_t a = strlen(str(t)), b = strlen(str(part));
  return from_num(b <= a && strcmp(str(t) + a - b, str(part)) == 0 ? 1 : 0);
}

/** One letter (UTF-8) length in bytes. */
static int letter_bytes(const char *s) {
  int n = 1;
  while (s[n] && is_continuation((unsigned char)s[n])) n++;
  return n;
}

/** Simple patterns: * any text, _ exactly one letter, # exactly one digit. */
static int match_here(const char *t, const char *p) {
  if (!*p) return !*t;
  if (*p == '*') {
    for (const char *k = t;; k += letter_bytes(k)) {
      if (match_here(k, p + 1)) return 1;
      if (!*k) return 0;
    }
  }
  if (!*t) return 0;
  if (*p == '_') return match_here(t + letter_bytes(t), p + 1);
  if (*p == '#') return *t >= '0' && *t <= '9' && match_here(t + 1, p + 1);
  int n = letter_bytes(p);
  return strncmp(t, p, n) == 0 && match_here(t + n, p + n);
}

V pg_text_matches(V t, V pattern) { return from_num(match_here(str(t), str(pattern)) ? 1 : 0); }

// ---------- lists: neighbours and insertion next to an item (v0.11) ----------

static int64_t find_item(V a, V value, V kind, V ctx) {
  int64_t k = (int64_t)num(pg_array_position(a, value, kind)) - 1;
  if (k < 0) {
    char *shown = value_text(value, (int64_t)kind, 1);
    fail(ctx, "%s is not in %s", shown, ctx_name(ctx));
  }
  return k;
}

V pg_array_neighbour(V a, V value, V kind, V after, V ctx) {
  int64_t k = find_item(a, value, kind, ctx);
  int64_t n = after ? k + 1 : k - 1;
  if (n < 0 || n >= arr(a)->length) {
    char *shown = value_text(value, (int64_t)kind, 1);
    fail(ctx, "there is no item %s %s in %s", tr(after ? "after" : "before"), shown, ctx_name(ctx));
  }
  return arr(a)->items[n];
}

void pg_array_insert_near(V a, V value, V reference, V kind, V after, V ctx) {
  int64_t k = find_item(a, reference, kind, ctx);
  pg_array_insert(a, value, from_num((double)(k + 1 + (after ? 1 : 0))), ctx);
}

void pg_array_swap(V a, V i, V j, V ctx) {
  PgArray *p = arr(a);
  int64_t x = index_of(p, i, ctx, 0), y = index_of(p, j, ctx, 0);
  V t = p->items[x];
  p->items[x] = p->items[y];
  p->items[y] = t;
}

// ---------- asking and showing (v0.11) ----------

V pg_ask(V prompt) {
  fputs(str(prompt), stdout);
  if (str(prompt)[0]) fputc(' ', stdout);
  fflush(stdout);
  char *line = NULL;
  size_t cap = 0;
  ssize_t n = getline(&line, &cap, stdin);
  if (n <= 0) return from_str("");
  if (line[n - 1] == '\n') line[n - 1] = 0;
  return from_str(line);
}

/** show … in red, show bold …: colors only in a real terminal. color: 0 none, 1 red, 2 green, 3 yellow, 4 blue, 5 magenta, 6 cyan, 7 white, 8 gray */
void pg_show_styled(V text, V bold, V color) {
  static const char *codes[] = { "", "31", "32", "33", "34", "35", "36", "37", "90" };
  if (isatty(1) && (bold || color)) {
    printf("\x1b[%s%s%sm%s\x1b[0m\n", bold ? "1" : "", bold && color ? ";" : "", color ? codes[color] : "", str(text));
  } else {
    puts(str(text));
  }
}

/** show tab as table: one column per field (or one column for simple values). */
V pg_table_text(V a, V type) {
  const TypeDesc *t = (const TypeDesc *)(uintptr_t)type;
  const TypeDesc *item = (const TypeDesc *)t->a;
  PgArray *rows = arr(a);
  int64_t columns = 1;
  const ClassDesc *c = NULL;
  if (item->kind == TYPE_OBJECT) {
    c = (const ClassDesc *)item->a;
    columns = 0;
    for (int64_t k = 0; k < c->count; k++) if (c->names[k]) columns++;
  }
  int64_t *fields = reserve(sizeof(int64_t) * (columns ? columns : 1));
  if (c) { int64_t j = 0; for (int64_t k = 0; k < c->count; k++) if (c->names[k]) fields[j++] = k; }
  char ***cells = reserve(sizeof(char **) * (rows->length + 1));
  int64_t *widths = calloc((size_t)(columns ? columns : 1), sizeof(int64_t));
  cells[0] = reserve(sizeof(char *) * (columns ? columns : 1));
  for (int64_t j = 0; j < columns; j++) {
    cells[0][j] = c ? (char *)c->names[fields[j]] : "value";
    widths[j] = letter_count(cells[0][j]);
  }
  for (int64_t r = 0; r < rows->length; r++) {
    cells[r + 1] = reserve(sizeof(char *) * (columns ? columns : 1));
    for (int64_t j = 0; j < columns; j++) {
      cells[r + 1][j] = c ? describe(field(rows->items[r], fields[j] + 1), c->types[fields[j]], 0) : describe(rows->items[r], item, 0);
      int64_t w = letter_count(cells[r + 1][j]);
      if (w > widths[j]) widths[j] = w;
    }
  }
  size_t cap = 64, len = 0;
  char *out = reserve(cap);
  out[0] = 0;
  for (int64_t r = 0; r <= rows->length; r++) {
    for (int64_t j = 0; j < columns; j++) {
      append(&out, &len, &cap, cells[r][j]);
      if (j < columns - 1) for (int64_t k = letter_count(cells[r][j]); k < widths[j] + 2; k++) append(&out, &len, &cap, " ");
    }
    if (r < rows->length) append(&out, &len, &cap, "\n");
  }
  return from_str(out);
}

// ---------- the program and the system (v0.12) ----------


enum { TYPE_FILE = 17, TYPE_FOLDER = 18 };
enum { PERMISSION_FILES = 1, PERMISSION_NETWORK = 2, PERMISSION_SYSTEM = 4 };

static int program_argc = 0;
static char **program_argv = NULL;
static int64_t permissions = 0; // nothing is allowed by default

/** Called first by main: keeps the arguments for $args. */
void pg_start(int argc, char **argv, char *stack_top) {
  program_argc = argc;
  program_argv = argv;
  gc_stack_top = stack_top; // the collector can start working
  if (getenv("PG_GC_REPORT")) atexit(pg_gc_report);
}

void pg_authorize(V bits, V grant) {
  if (grant) permissions |= (int64_t)bits;
  else permissions &= ~(int64_t)bits;
}

/** Refuses if a permission is not given (any more, after "unauthorize"). */
void pg_need(V bit, V ctx) {
  if (permissions & (int64_t)bit) return;
  const char *name = bit == PERMISSION_FILES ? "files" : bit == PERMISSION_NETWORK ? "network" : "system";
  fail(ctx, "the permission \"%s\" is not given here: write \"authorize %s\" before", name, name);
}

void pg_quit(V message) {
  if (message) puts(str(message));
  fflush(stdout);
  exit(0);
}

// --- $ values ---

V pg_system_args(void) {
  PgArray *a = new_array(program_argc);
  for (int i = 1; i < program_argc; i++) push(a, from_str(program_argv[i]));
  return from_ptr(a);
}

V pg_system_env(V name) {
  const char *v = getenv(str(name));
  return from_str(v ? v : "");
}

V pg_system_os(void) {
#if defined(__APPLE__)
  return from_str("mac");
#elif defined(_WIN32)
  return from_str("windows");
#else
  return from_str("linux");
#endif
}

V pg_system_today(void) {
  time_t now = time(NULL);
  struct tm t;
  localtime_r(&now, &t);
  return from_num((double)days_from_civil(t.tm_year + 1900, t.tm_mon + 1, t.tm_mday));
}

V pg_system_now(void) {
  time_t now = time(NULL);
  struct tm t;
  localtime_r(&now, &t);
  double days = (double)days_from_civil(t.tm_year + 1900, t.tm_mon + 1, t.tm_mday);
  return from_num(days * 86400 + t.tm_hour * 3600 + t.tm_min * 60 + t.tm_sec);
}

// --- files and folders: a File or a Folder is the address of its path ---

V pg_path_new(V text) {
  size_t n = strlen(str(text));
  while (n > 1 && str(text)[n - 1] == '/') n--; // "docs/" is "docs"
  return from_str(copy_text(str(text), n));
}

/** "docs/notes.txt" → "notes.txt" */
V pg_path_name(V path) {
  const char *p = str(path);
  const char *slash = strrchr(p, '/');
  return from_str(slash ? copy_text(slash + 1, strlen(slash + 1)) : p);
}

/** "docs/notes.txt" → "docs", "notes.txt" → "." */
V pg_path_parent(V path) {
  const char *p = str(path);
  const char *slash = strrchr(p, '/');
  if (!slash) return from_str(".");
  if (slash == p) return from_str("/");
  return from_str(copy_text(p, (size_t)(slash - p)));
}

V pg_path_exists(V path, V folder) {
  struct stat s;
  if (stat(str(path), &s) != 0) return from_num(0);
  int is_folder = S_ISDIR(s.st_mode);
  return from_num((folder ? is_folder : !is_folder) ? 1 : 0);
}

/** Creates the missing folders above a file: put … in new File("a/b/c.txt") creates a and a/b. */
static void make_parents(const char *path) {
  char *p = copy_text(path, strlen(path));
  for (char *c = p + 1; *c; c++) {
    if (*c != '/') continue;
    *c = 0;
    mkdir(p, 0755);
    *c = '/';
  }
}

void pg_file_write(V path, V text, V append_it, V ctx) {
  make_parents(str(path));
  int new_line = 0; // add … to a file: the text goes on a new line
  if (append_it) {
    FILE *before = fopen(str(path), "rb");
    if (before) {
      if (fseek(before, -1, SEEK_END) == 0 && fgetc(before) != '\n') new_line = 1;
      fclose(before);
    }
  }
  FILE *f = fopen(str(path), append_it ? "a" : "w");
  if (!f) fail(ctx, "cannot write in \"%s\": %s", str(path), strerror(errno));
  if (new_line) fputc('\n', f);
  fputs(str(text), f);
  fclose(f);
}

V pg_file_read(V path, V ctx) {
  struct stat s;
  if (stat(str(path), &s) == 0 && S_ISDIR(s.st_mode)) fail(ctx, "\"%s\" is a folder, not a file", str(path));
  FILE *f = fopen(str(path), "rb");
  if (!f) fail(ctx, "cannot read \"%s\": %s", str(path), errno == ENOENT ? "the file does not exist" : strerror(errno));
  size_t cap = 4096, len = 0;
  char *out = reserve(cap);
  size_t n;
  while ((n = fread(out + len, 1, cap - len - 1, f)) > 0) {
    len += n;
    if (cap - len - 1 == 0) {
      cap *= 2;
      out = realloc(out, cap);
    }
  }
  fclose(f);
  out[len] = 0;
  return from_str(out);
}

static int path_compare(const void *x, const void *y) { return strcmp(str(*(const V *)x), str(*(const V *)y)); }

static void list_folder(const char *path, int folders, int deep, PgArray *out) {
  DIR *d = opendir(path);
  if (!d) return;
  struct dirent *e;
  while ((e = readdir(d))) {
    if (e->d_name[0] == '.') continue; // ".", "..", and hidden files like .DS_Store
    char *child = NULL;
    asprintf(&child, "%s/%s", path, e->d_name);
    struct stat s;
    if (stat(child, &s) != 0) continue;
    int is_folder = S_ISDIR(s.st_mode);
    if (is_folder == folders) push(out, from_str(child));
    if (is_folder && deep) list_folder(child, folders, deep, out);
  }
  closedir(d);
}

/** files of docs, folders of docs, all files under docs: paths sorted by name. */
V pg_folder_list(V path, V folders, V deep, V ctx) {
  struct stat s;
  if (stat(str(path), &s) != 0) fail(ctx, "the folder \"%s\" does not exist", str(path));
  if (!S_ISDIR(s.st_mode)) fail(ctx, "\"%s\" is a file, not a folder", str(path));
  PgArray *out = new_array(8);
  list_folder(str(path), (int)folders, (int)deep, out);
  qsort(out->items, (size_t)out->length, sizeof(V), path_compare);
  return from_ptr(out);
}

// --- documents: all keys under ---

static void doc_all_keys(PgDoc *d, const char *prefix, PgArray *out) {
  if (d->tag != DOC_OBJECT) return;
  for (int64_t k = 0; k < d->length; k++) {
    char *key = NULL;
    if (prefix[0]) asprintf(&key, "%s.%s", prefix, d->keys[k]);
    else key = d->keys[k];
    push(out, from_str(key));
    doc_all_keys(d->items[k], key, out);
  }
}

V pg_doc_all_keys(V d) {
  PgArray *out = new_array(8);
  doc_all_keys(doc(d), "", out);
  return from_ptr(out);
}

// --- running other programs ---

/** Runs a program and waits for it; gives its exit code. With `capture`, what it prints is kept. */
static int run_program(char **argv, char **captured) {
  int pipe_ends[2];
  if (captured && pipe(pipe_ends) != 0) return -1;
  fflush(stdout);
  fflush(stderr);
  pid_t pid = fork();
  if (pid < 0) return -1;
  if (pid == 0) {
    if (captured) {
      dup2(pipe_ends[1], 1);
      close(pipe_ends[0]);
      close(pipe_ends[1]);
      FILE *quiet = fopen("/dev/null", "w"); // our own message says what went wrong
      if (quiet) dup2(fileno(quiet), 2);
    }
    execvp(argv[0], argv);
    _exit(127);
  }
  if (captured) {
    close(pipe_ends[1]);
    size_t cap = 4096, len = 0;
    char *out = reserve(cap);
    ssize_t n;
    while ((n = read(pipe_ends[0], out + len, cap - len - 1)) > 0) {
      len += (size_t)n;
      if (cap - len - 1 == 0) {
        cap *= 2;
        out = realloc(out, cap);
      }
    }
    close(pipe_ends[0]);
    out[len] = 0;
    *captured = out;
  }
  int status = 0;
  waitpid(pid, &status, 0);
  return WIFEXITED(status) ? WEXITSTATUS(status) : -1;
}

/** get "https://…": the content of a web address, with curl. */
V pg_get(V url, V ctx) {
  char *argv[] = { "curl", "--silent", "--fail", "--location", "--max-time", "30", "--", (char *)str(url), NULL };
  char *out = NULL;
  int code = run_program(argv, &out);
  if (code == 127) fail(ctx, "cannot get \"%s\": the program curl is missing", str(url));
  if (code != 0) fail(ctx, "cannot get \"%s\" (no answer, or an error page)", str(url));
  return from_str(out);
}

/** launch "hello.parag" with …: runs another Paragraph file with the paragraph command. */
void pg_launch(V path, V args, V dir, V node, V cli, V ctx) {
  char *full = NULL;
  if (str(path)[0] == '/') full = (char *)str(path);
  else asprintf(&full, "%s/%s", str(dir), str(path));
  struct stat s;
  if (stat(full, &s) != 0) fail(ctx, "cannot find \"%s\"", str(path));
  PgArray *a = arr(args);
  char **argv = reserve(sizeof(char *) * (size_t)(a->length + 5));
  argv[0] = (char *)str(node);
  argv[1] = (char *)str(cli);
  argv[2] = "launch";
  argv[3] = full;
  for (int64_t k = 0; k < a->length; k++) argv[4 + k] = (char *)str(a->items[k]);
  argv[4 + a->length] = NULL;
  int code = run_program(argv, NULL);
  if (code != 0) fail(ctx, "\"%s\" stopped with an error", str(path));
}

/** A Date or a DateTime written so it can be read back: "2026-11-30", "2026-11-30 14:30" (in a Document). */
V pg_moment_iso(V v, V with_time) {
  double t = num(v);
  int64_t days = with_time ? (int64_t)(t / 86400) : (int64_t)t;
  if (with_time && (double)days * 86400 > t) days--;
  int64_t y, m, d;
  civil_from_days(days, &y, &m, &d);
  char *out = NULL;
  if (with_time) asprintf(&out, "%04lld-%02lld-%02lld %s", (long long)y, (long long)m, (long long)d, time_text(t - (double)days * 86400));
  else asprintf(&out, "%04lld-%02lld-%02lld", (long long)y, (long long)m, (long long)d);
  return from_str(out);
}


// ---------- timers and reactions (v0.13) ----------
// One thread: a reaction runs right after its variable changes; a timer runs only while the program
// waits (wait, wait until) or after the end of main. Their bodies are routines of the generated code.

enum { TASK_ACTIVE = 0, TASK_PAUSED = 1, TASK_STOPPED = 2 };
enum { TYPE_TIMER = 19, TYPE_REACTION = 20 };

typedef struct PgTask {
  int64_t is_timer;
  int64_t state;
  int64_t running;          // a task never runs inside itself
  void (*body)(void);
  V *address;               // reaction: the watched case
  int64_t kind;             // reaction: 0 compare numbers, 1 compare texts, 2 always
  double interval;          // timer: seconds
  double due;               // timer: when it runs next (seconds, monotonic clock)
  double remaining;         // timer: left before it runs, while paused
  struct PgTask *next;
} PgTask;

static PgTask *task_list = NULL;

static double clock_now(void) {
  struct timespec t;
  clock_gettime(CLOCK_MONOTONIC, &t);
  return (double)t.tv_sec + (double)t.tv_nsec / 1e9;
}

static void sleep_for(double seconds) {
  if (seconds <= 0) return;
  fflush(stdout);
  struct timespec ts = { (time_t)seconds, (long)((seconds - floor(seconds)) * 1e9) };
  nanosleep(&ts, NULL);
}

static PgTask *add_task(void) {
  PgTask *t = calloc(1, sizeof(PgTask));
  PgTask **end = &task_list;
  while (*end) end = &(*end)->next;
  *end = t;
  return t;
}

V pg_reaction_new(V address, V body, V kind) {
  PgTask *t = add_task();
  t->address = (V *)(uintptr_t)address;
  t->body = (void (*)(void))(uintptr_t)body;
  t->kind = (int64_t)kind;
  return from_ptr(t);
}

V pg_timer_new(V duration, V body, V ctx) {
  double interval = duration_total(duration);
  if (interval <= 0) fail(ctx, "a timer needs a duration above zero");
  PgTask *t = add_task();
  t->is_timer = 1;
  t->interval = interval;
  t->due = clock_now() + interval;
  t->body = (void (*)(void))(uintptr_t)body;
  return from_ptr(t);
}

static PgTask *running_stack[256];
static int64_t running_depth = 0;

static int64_t tasks_running(void) { return running_depth; }

static void unwind_tasks(int64_t depth) {
  while (running_depth > depth) running_stack[--running_depth]->running = 0;
}

static void run_task(PgTask *t) {
  if (running_depth >= 256) { fputs("Error: too many timers and reactions inside each other\n", stderr); exit(1); }
  running_stack[running_depth++] = t;
  t->running = 1;
  t->body();
  t->running = 0;
  running_depth--;
}

/** A case of main has changed (or a case reached with "&"): run the reactions that watch it. */
void pg_notify(V address, V old) {
  for (PgTask *t = task_list; t; t = t->next) {
    if (t->is_timer || t->state != TASK_ACTIVE || t->running || t->address != (V *)(uintptr_t)address) continue;
    V now = *t->address;
    if (t->kind == 0 && now == old) continue;                         // same number: nothing changed
    if (t->kind == 1 && strcmp(str(now), str(old)) == 0) continue;    // same text
    run_task(t);
  }
}

void pg_task_pause(V task) {
  PgTask *t = (PgTask *)(uintptr_t)task;
  if (t->state != TASK_ACTIVE) return;
  if (t->is_timer) t->remaining = t->due - clock_now();
  t->state = TASK_PAUSED;
}

void pg_task_resume(V task) {
  PgTask *t = (PgTask *)(uintptr_t)task;
  if (t->state != TASK_PAUSED) return; // a stopped task stays stopped
  if (t->is_timer) t->due = clock_now() + (t->remaining > 0 ? t->remaining : 0);
  t->state = TASK_ACTIVE;
}

void pg_task_stop(V task) { ((PgTask *)(uintptr_t)task)->state = TASK_STOPPED; }

/** The active timer that runs first, or NULL. */
static PgTask *next_timer(void) {
  PgTask *best = NULL;
  for (PgTask *t = task_list; t; t = t->next) {
    if (!t->is_timer || t->state != TASK_ACTIVE || t->running) continue;
    if (!best || t->due < best->due) best = t;
  }
  return best;
}

/** Sleeps until the timer is due, runs it, and plans its next turn. */
static void fire(PgTask *t) {
  sleep_for(t->due - clock_now());
  t->due += t->interval;
  run_task(t);
}

static int scheduler_step(void);
static double next_event(void);
static void job_wait(double wake);

static void wait_with_timers(double seconds) {
  double end = clock_now() + seconds;
  for (;;) {
    if (scheduler_step()) continue; // tasks and timers that were due have run
    double next = next_event();
    if (next > end) break;
    sleep_for(next - clock_now());
  }
  sleep_for(end - clock_now());
}

/** wait until …: the condition is false; let the tasks and the timers run (or give up: nothing can change it). */
void pg_wait_step(V ctx) {
  if (current_job) {
    job_wait(clock_now()); // the others run, then this task looks again
    return;
  }
  if (scheduler_step()) return;
  double next = next_event();
  if (next == INFINITY) fail(ctx, "the condition is false and no timer or task is running: it can never become true");
  sleep_for(next - clock_now());
}

/** After the end of main: the timers and the tasks go on until they are all over (or paused). */
void pg_run_timers(void) {
  for (;;) {
    if (scheduler_step()) continue;
    double next = next_event();
    if (next == INFINITY) break;
    sleep_for(next - clock_now());
  }
}

static const char *TASK_STATES[] = { "active", "paused", "stopped" };
static const char *TASK_STATES_FR[] = { "active", "en pause", "arrêtée" };

static char *task_text(V v) {
  PgTask *t = (PgTask *)(uintptr_t)v;
  char *out = NULL;
  if (t->is_timer) asprintf(&out, FR("Timer(every %s, %s)", "Timer(tous_les %s, %s)"), duration_text(pg_duration_unit(from_num(t->interval), 1)), (french ? TASK_STATES_FR : TASK_STATES)[t->state]);
  else asprintf(&out, "Reaction(%s)", (french ? TASK_STATES_FR : TASK_STATES)[t->state]);
  return out;
}

// ---------- unsafe (v0.13): whole numbers wrap around instead of failing ----------

V pg_wrap_whole(V value, V type, V ctx) {
  (void)ctx;
  double x = num(value);
  int64_t i = (int64_t)x;
  switch ((int64_t)type) {
    case 0: return from_num((double)(int8_t)i);
    case 1: return from_num((double)(int16_t)i);
    case 2: return from_num((double)(int32_t)i);
    case 4: return from_num((double)(uint8_t)i);
    case 5: return from_num((double)(uint16_t)i);
    case 6: return from_num((double)(uint32_t)i);
    case 7: return from_num((double)(uint64_t)i);
    default: return from_num((double)i);
  }
}


// ---------- deep copies (v0.14): "=" copies an array of arrays, and the arrays inside ----------

static V deep_copy(V v, const TypeDesc *t) {
  if (t->kind == TYPE_ARRAY) {
    PgArray *a = arr(v);
    PgArray *out = new_array(a->length);
    for (int64_t k = 0; k < a->length; k++) push(out, deep_copy(a->items[k], (const TypeDesc *)t->a));
    return from_ptr(out);
  }
  if (t->kind == TYPE_MAP) {
    PgMap *m = map(v);
    V out = pg_map_copy(v);
    for (int64_t k = 0; k < m->length; k++) map(out)->values[k] = deep_copy(m->values[k], (const TypeDesc *)t->b);
    return out;
  }
  return v; // numbers and texts never change; objects, Lists and Documents are shared
}

V pg_value_copy(V v, V type) { return deep_copy(v, (const TypeDesc *)(uintptr_t)type); }

/** An object (or an array) changed inside: wake the reactions watching a variable that holds it. */
void pg_notify_object(V object) {
  for (PgTask *t = task_list; t; t = t->next) {
    if (t->is_timer || t->state != TASK_ACTIVE || t->running || t->kind != 2 || *t->address != object) continue;
    run_task(t);
  }
}


// ---------- polymorphism and locks (v0.16) ----------

/** t.print(): the version of print for the class of t, from a table { class, routine, class, routine… }. */
V pg_dispatch(V object, V table, V count, V ctx) {
  const ClassDesc *c = class_of(object);
  const V *pairs = (const V *)(uintptr_t)table;
  for (int64_t i = 0; i < (int64_t)count; i++) {
    if ((const ClassDesc *)(uintptr_t)pairs[2 * i] == c) return pairs[2 * i + 1];
  }
  fail(ctx, "%s has no version for %s", ctx_name(ctx), c->name);
  return 0;
}

/** p is Student: the class of p, or one of its parents. */
V pg_object_is(V object, V klass) {
  for (const ClassDesc *c = class_of(object); c; c = c->parent) if ((V)(uintptr_t)c == klass) return from_num(1);
  return from_num(0);
}

/** t can Printable: written after "can" by its class or one of its parents. */
V pg_object_can(V object, V ability) {
  for (const ClassDesc *c = class_of(object); c; c = c->parent) {
    for (int64_t k = 0; k < c->can_count; k++) if (strcmp(c->can[k], str(ability)) == 0) return from_num(1);
  }
  return from_num(0);
}

void pg_object_lock(V object, V on) {
  V *head = (V *)(uintptr_t)object;
  if (on) head[0] |= OBJECT_LOCKED;
  else head[0] &= ~(V)OBJECT_LOCKED;
}

/** Before changing a field: the object must not be locked. */
void pg_object_check(V object, V ctx) {
  if (((V *)(uintptr_t)object)[0] & OBJECT_LOCKED) {
    fail(ctx, "\"%s\" is locked: write \"unlock %s\" first", ctx_name(ctx), ctx_name(ctx));
  }
}

static V *locked_addresses = NULL;
static int64_t locked_count = 0, locked_capacity = 0;

/** lock x / unlock x for a variable: its address is kept in a small list. */
void pg_lock_address(V address, V on) {
  for (int64_t i = 0; i < locked_count; i++) {
    if (locked_addresses[i] == address) {
      if (!on) locked_addresses[i] = locked_addresses[--locked_count];
      return;
    }
  }
  if (!on) return;
  if (locked_count == locked_capacity) {
    locked_capacity = locked_capacity ? locked_capacity * 2 : 8;
    locked_addresses = realloc(locked_addresses, sizeof(V) * (size_t)locked_capacity);
  }
  locked_addresses[locked_count++] = address;
}

void pg_check_unlocked(V address, V ctx) {
  for (int64_t i = 0; i < locked_count; i++) {
    if (locked_addresses[i] == address) fail(ctx, "\"%s\" is locked: write \"unlock %s\" first", ctx_name(ctx), ctx_name(ctx));
  }
}


// ---------- launch, without Node (v0.17) ----------

/**
 * launch "hello.parag" with …, when the file was written as it is: hello.parag was compiled with this
 * program (its main is `entry`). It runs in a copy of this process (fork), which starts from scratch:
 * no permission, no timer, no try_it waiting.
 */
void pg_launch_embedded(V entry, V args, V path, V ctx) {
  fflush(stdout);
  fflush(stderr);
  pid_t pid = fork();
  if (pid < 0) fail(ctx, "cannot launch \"%s\"", str(path));
  if (pid == 0) {
    permissions = 0;
    french = 0;
    task_list = NULL;
    running_depth = 0;
    handlers = NULL;
    locked_count = 0;
    PgArray *a = arr(args);
    char **argv = reserve(sizeof(char *) * (size_t)(a->length + 2));
    argv[0] = (char *)str(path);
    for (int64_t k = 0; k < a->length; k++) argv[k + 1] = (char *)str(a->items[k]);
    argv[a->length + 1] = NULL;
    int (*child_main)(int, char **) = (int (*)(int, char **))(uintptr_t)entry;
    int code = child_main((int)a->length + 1, argv);
    fflush(stdout);
    fflush(stderr);
    _exit(code);
  }
  int status = 0;
  waitpid(pid, &status, 0);
  if (!WIFEXITED(status) || WEXITSTATUS(status) != 0) fail(ctx, "\"%s\" stopped with an error", str(path));
}


// ---------- wide numbers: bigint, unsigned bigint, exact as 64-bit integers (v0.17) ----------

static const char *WIDE_NAMES[] = { "", "", "", "", "", "bigint", "unsigned bigint", "exact" };

V pg_wide_text(V v, V kind) { return from_str(value_text(v, (int64_t)kind, 0)); }

V pg_u64_to_double(V v) { return from_num((double)(uint64_t)v); }

/** Rounds n / d to the nearest integer (halves to the even one), like the old roundsd. */
static __int128 divide_rounded(__int128 n, __int128 d) {
  __int128 q = n / d, r = n % d;
  __int128 twice = r * 2;
  if (twice < 0) twice = -twice;
  __int128 ad = d < 0 ? -d : d;
  if (twice > ad || (twice == ad && (q % 2 != 0))) q += ((n < 0) != (d < 0)) ? -1 : 1;
  return q;
}

static V wide_from_128(__int128 x, V ctx) {
  if (x > INT64_MAX || x < INT64_MIN) fail(ctx, "the result is too big for an exact number (beyond 9223372036854.775807)");
  return (V)(int64_t)x;
}

V pg_exact_mul(V a, V b, V ctx) { return wide_from_128(divide_rounded((__int128)(int64_t)a * (int64_t)b, 1000000), ctx); }

V pg_exact_div(V a, V b, V ctx) {
  if ((int64_t)b == 0) fail(ctx, "cannot divide by zero");
  return wide_from_128(divide_rounded((__int128)(int64_t)a * 1000000, (int64_t)b), ctx);
}

V pg_exact_div_whole(V a, V n, V ctx) {
  if ((int64_t)n == 0) fail(ctx, "cannot divide by zero");
  return wide_from_128(divide_rounded((__int128)(int64_t)a, (int64_t)n), ctx);
}

/** price + 10% / price - 10%, in millionths. */
V pg_exact_percent(V a, V percent, V plus) {
  long double factor = plus ? 1.0L + (long double)num(percent) : 1.0L - (long double)num(percent);
  return (V)(int64_t)rintl((long double)(int64_t)a * factor);
}

V pg_wide_pow(V base, V exponent, V ctx) {
  int64_t b = (int64_t)base, e = (int64_t)exponent, result = 1;
  if (e < 0) fail(ctx, "a bigint power needs an exponent of 0 or more");
  while (e-- > 0) {
    if (__builtin_mul_overflow(result, b, &result)) fail(ctx, "the result is too big for a bigint (beyond 9223372036854775807)");
  }
  return (V)result;
}

/** An ordinary number becomes wide: its whole part (bigint), or its millionths (exact). */
V pg_double_to_wide(V value, V kind, V ctx) {
  double x = num(value);
  if (kind == KIND_EXACT) {
    long double scaled = rintl((long double)x * 1000000.0L);
    if (!(scaled > -9223372036854775808.0L && scaled < 9223372036854775808.0L)) fail(ctx, "%.15g is too big for an exact number", x);
    return (V)(int64_t)scaled;
  }
  double whole = trunc(x);
  if (kind == KIND_UINT64) {
    if (!(whole >= 0 && whole < 18446744073709551616.0)) fail(ctx, "%.15g does not fit in an unsigned bigint (0 to 18446744073709551615)", x);
    return (V)(uint64_t)whole;
  }
  if (!(whole >= -9223372036854775808.0 && whole < 9223372036854775808.0)) fail(ctx, "%.15g does not fit in a bigint (-9223372036854775808 to 9223372036854775807)", x);
  return (V)(int64_t)whole;
}

/** bigint ↔ unsigned bigint ↔ exact. */
V pg_wide_convert(V value, V from, V to, V ctx) {
  if (from == to) return value;
  // first the exact value as a signed 128-bit number of units (or millionths for exact)
  __int128 x = from == KIND_UINT64 ? (__int128)(uint64_t)value : (__int128)(int64_t)value;
  if (from == KIND_EXACT) x /= 1000000; // keep the whole part
  if (to == KIND_EXACT) {
    x *= 1000000;
    if (x > INT64_MAX || x < INT64_MIN) fail(ctx, "this number is too big for an exact number");
    return (V)(int64_t)x;
  }
  if (to == KIND_UINT64) {
    if (x < 0) fail(ctx, "%lld does not fit in an unsigned bigint (0 to 18446744073709551615)", (long long)x);
    return (V)(uint64_t)x;
  }
  if (x > INT64_MAX) fail(ctx, "%llu does not fit in a bigint (-9223372036854775808 to 9223372036854775807)", (unsigned long long)x);
  return (V)(int64_t)x;
}

/** "123456789012345678" as bigint, "19.99" as exact: read exactly, without going through a double. */
V pg_text_to_wide(V text, V kind, V ctx) {
  const char *s = str(text);
  while (*s == ' ') s++;
  int negative = *s == '-';
  if (*s == '-' || *s == '+') s++;
  if (!(*s >= '0' && *s <= '9')) fail(ctx, "\"%s\" is not a number", str(text));
  unsigned __int128 whole = 0, frac = 0;
  int frac_digits = 0;
  for (; *s >= '0' && *s <= '9'; s++) {
    whole = whole * 10 + (unsigned)(*s - '0');
    if (whole > (unsigned __int128)UINT64_MAX * 1000000) fail(ctx, "\"%s\" is too big for %s %s", str(text), kind == KIND_EXACT ? "an" : "a", WIDE_NAMES[kind]);
  }
  if (*s == '.') {
    if (kind != KIND_EXACT) fail(ctx, "\"%s\" is not a whole number", str(text));
    for (s++; *s >= '0' && *s <= '9'; s++) {
      if (++frac_digits > 6) fail(ctx, "\"%s\" has more than 6 digits after the dot", str(text));
      frac = frac * 10 + (unsigned)(*s - '0');
    }
  }
  while (*s == ' ') s++;
  if (*s) fail(ctx, "\"%s\" is not a number", str(text));
  while (frac_digits++ < 6 && kind == KIND_EXACT) frac *= 10;
  __int128 x = kind == KIND_EXACT ? (__int128)(whole * 1000000 + frac) : (__int128)whole;
  if (negative) x = -x;
  if (kind == KIND_UINT64) {
    if (x < 0 || x > (__int128)UINT64_MAX) fail(ctx, "\"%s\" does not fit in an unsigned bigint", str(text));
    return (V)(uint64_t)x;
  }
  if (x > INT64_MAX || x < INT64_MIN) fail(ctx, "\"%s\" does not fit in %s %s", str(text), kind == KIND_EXACT ? "an" : "a", WIDE_NAMES[kind]);
  return (V)(int64_t)x;
}


// ---------- pause: a breakpoint (v0.18) ----------
// The compiler writes, for each "pause", the variables that can be seen there: { name, type, where, offset }.
// The program stops, shows "paused at …", and reads commands: a name (x, p.name, tab[2], ages["Ana"]),
// "show …", ":vars", ":resume", ":end_it", ":help".

typedef struct PauseVar {
  const char *name;
  const TypeDesc *type;
  int64_t where;      // 0: a case of the frame, 1: a constant of the program, 2: a case holding an address (&)
  int64_t offset;     // from rbp (0 and 2), or the address (1)
} PauseVar;

static V pause_read(const PauseVar *v, char *frame) {
  if (v->where == 1) return *(V *)(uintptr_t)v->offset;
  V *place = (V *)(frame + v->offset);
  return v->where == 2 ? *(V *)(uintptr_t)*place : *place;
}

/** Follows .field and [index] after a value; returns 0 (and says why) if it cannot. */
static int pause_follow(const char **p, V *value, const TypeDesc **type) {
  while (**p == '.' || **p == '[') {
    const TypeDesc *t = *type;
    if (t->kind == 22) { // T or nothing
      if (*value == NOTHING) { puts("it is nothing here"); return 0; }
      t = (const TypeDesc *)t->a;
    } else if (t->kind == 21) { // a box
      if (*value == NOTHING) { puts("it is nothing here"); return 0; }
      const PgBox *b = (const PgBox *)(uintptr_t)*value;
      *value = b->value;
      t = b->type;
    }
    if (**p == '.') {
      (*p)++;
      char name[128];
      int n = 0;
      while ((isalnum((unsigned char)**p) || **p == '_') && n < 127) name[n++] = *(*p)++;
      name[n] = 0;
      if (t->kind == TYPE_OBJECT) {
        const ClassDesc *c = class_of(*value);
        int64_t k = 0;
        while (k < c->count && !(c->names[k] && strcmp(c->names[k], name) == 0)) k++;
        if (k == c->count) { printf(tr("%s has no field \"%s\"\n"), c->name, name); return 0; }
        *value = field(*value, k + 1);
        *type = c->types[k];
        continue;
      }
      if (t->kind == TYPE_DOCUMENT) {
        PgDoc *d = doc(*value);
        int64_t k = d->tag == DOC_OBJECT ? doc_find(d, name) : -1;
        if (k < 0) { printf(tr("the document has no field \"%s\"\n"), name); return 0; }
        *value = from_ptr(d->items[k]);
        continue;
      }
      puts(tr("\".\" reads a field of an object or a document"));
      return 0;
    }
    // [index]
    (*p)++;
    while (**p == ' ') (*p)++;
    char key[256];
    int n = 0, quoted = **p == '"';
    if (quoted) (*p)++;
    while (**p && **p != (quoted ? '"' : ']') && n < 255) key[n++] = *(*p)++;
    key[n] = 0;
    if (quoted && **p == '"') (*p)++;
    while (**p == ' ') (*p)++;
    if (**p != ']') { puts(tr("expected \"]\"")); return 0; }
    (*p)++;
    if (t->kind == TYPE_ARRAY || t->kind == TYPE_LIST) {
      PgArray *a = arr(*value);
      long i = strtol(key, NULL, 10);
      if (i < 1 || i > a->length) { printf(tr("there is no item %s (%lld items)\n"), key, (long long)a->length); return 0; }
      *value = a->items[i - 1];
      *type = (const TypeDesc *)t->a;
      continue;
    }
    if (t->kind == TYPE_MAP) {
      PgMap *m = map(*value);
      const TypeDesc *kt = (const TypeDesc *)t->a;
      int64_t k = 0;
      for (; k < m->length; k++) {
        if (kt->kind == TYPE_TEXT || kt->kind == TYPE_LETTER) { if (strcmp(str(m->keys[k]), key) == 0) break; }
        else if (num(m->keys[k]) == strtod(key, NULL)) break;
      }
      if (k == m->length) { printf(tr("there is no key %s\n"), key); return 0; }
      *value = m->values[k];
      *type = (const TypeDesc *)t->b;
      continue;
    }
    puts(tr("\"[…]\" reads an item of an array or a map"));
    return 0;
  }
  return 1;
}

void pg_pause(V table, V count, V frame, V where) {
  const PauseVar *vars = (const PauseVar *)(uintptr_t)table;
  fflush(stdout);
  printf("%s\n", french_where(str(where)));
  char line[1024];
  for (;;) {
    printf("> ");
    fflush(stdout);
    if (!fgets(line, sizeof line, stdin)) { putchar('\n'); return; } // nothing more to read: go on
    line[strcspn(line, "\r\n")] = 0;
    char *p = line;
    while (*p == ' ') p++;
    if (!*p) continue;
    if (strcmp(p, ":resume") == 0) return;
    if (strcmp(p, ":end_it") == 0) {
      puts(tr("program stopped"));
      fflush(stdout);
      exit(1);
    }
    if (strcmp(p, ":help") == 0) {
      puts(tr("a name (x, p.name, tab[2], ages[\"Ana\"]) or \"show …\": its value\n:vars: every variable\n:resume: go on\n:end_it: stop the program"));
      continue;
    }
    if (strcmp(p, ":vars") == 0) {
      for (int64_t i = 0; i < (int64_t)count; i++) printf("%s = %s\n", vars[i].name, describe(pause_read(&vars[i], (char *)(uintptr_t)frame), vars[i].type, 1));
      if (count == 0) puts(tr("no variable here"));
      continue;
    }
    if (strncmp(p, "show ", 5) == 0) p += 5;
    while (*p == ' ') p++;
    char name[128];
    int n = 0;
    while ((isalnum((unsigned char)*p) || *p == '_') && n < 127) name[n++] = *p++;
    name[n] = 0;
    int64_t i = 0;
    while (i < (int64_t)count && strcmp(vars[i].name, name) != 0) i++;
    if (n == 0 || i == (int64_t)count) {
      printf(tr("unknown variable \"%s\" here (:vars lists them; :resume goes on)\n"), name);
      continue;
    }
    V value = pause_read(&vars[i], (char *)(uintptr_t)frame);
    const TypeDesc *type = vars[i].type;
    if (!pause_follow((const char **)&p, &value, &type)) continue;
    while (*p == ' ') p++;
    if (*p) { fputs(tr("only names can be read here, like x, p.name or tab[2]\n"), stdout); continue; }
    puts(describe(value, type, 0));
  }
}


// ---------- letters and their codes (v1.0) ----------

/** 65 as letter: 'A' (the code of a letter in Unicode, written in UTF-8). */
V pg_letter_from_code(V code, V ctx) {
  double x = num(code);
  int64_t c = (int64_t)x;
  if ((double)c != x || c < 1 || c > 0x10FFFF || (c >= 0xD800 && c <= 0xDFFF)) fail(ctx, "%.15g is not the code of a letter (1 to 1114111)", x);
  char out[5] = { 0 };
  if (c < 0x80) out[0] = (char)c;
  else if (c < 0x800) { out[0] = (char)(0xC0 | (c >> 6)); out[1] = (char)(0x80 | (c & 0x3F)); }
  else if (c < 0x10000) { out[0] = (char)(0xE0 | (c >> 12)); out[1] = (char)(0x80 | ((c >> 6) & 0x3F)); out[2] = (char)(0x80 | (c & 0x3F)); }
  else { out[0] = (char)(0xF0 | (c >> 18)); out[1] = (char)(0x80 | ((c >> 12) & 0x3F)); out[2] = (char)(0x80 | ((c >> 6) & 0x3F)); out[3] = (char)(0x80 | (c & 0x3F)); }
  return from_str(copy_text(out, strlen(out)));
}

/** code of 'A': 65 (the code of the first letter). */
V pg_letter_code(V text, V ctx) {
  const unsigned char *s = (const unsigned char *)str(text);
  if (!*s) fail(ctx, "%s is empty: it has no letter", ctx_name(ctx));
  int64_t c;
  if (s[0] < 0x80) c = s[0];
  else if ((s[0] & 0xE0) == 0xC0) c = ((s[0] & 0x1F) << 6) | (s[1] & 0x3F);
  else if ((s[0] & 0xF0) == 0xE0) c = ((s[0] & 0x0F) << 12) | ((s[1] & 0x3F) << 6) | (s[2] & 0x3F);
  else c = ((s[0] & 0x07) << 18) | ((s[1] & 0x3F) << 12) | ((s[2] & 0x3F) << 6) | (s[3] & 0x3F);
  return from_num((double)c);
}


// ---------- is a letter, is a digit (v1.6) ----------

// The letters of Unicode (the category L, as JavaScript /\\p{L}/u sees it), as ranges of code points.
// Generated with Node v22.12.0 (Unicode 16.0); used by "is a letter" (v1.6).
static const uint32_t LETTER_RANGES[][2] = {
  {0x41, 0x5a}, {0x61, 0x7a}, {0xaa, 0xaa}, {0xb5, 0xb5}, {0xba, 0xba}, {0xc0, 0xd6}, {0xd8, 0xf6},
  {0xf8, 0x2c1}, {0x2c6, 0x2d1}, {0x2e0, 0x2e4}, {0x2ec, 0x2ec}, {0x2ee, 0x2ee}, {0x370, 0x374},
  {0x376, 0x377}, {0x37a, 0x37d}, {0x37f, 0x37f}, {0x386, 0x386}, {0x388, 0x38a}, {0x38c, 0x38c},
  {0x38e, 0x3a1}, {0x3a3, 0x3f5}, {0x3f7, 0x481}, {0x48a, 0x52f}, {0x531, 0x556}, {0x559, 0x559},
  {0x560, 0x588}, {0x5d0, 0x5ea}, {0x5ef, 0x5f2}, {0x620, 0x64a}, {0x66e, 0x66f}, {0x671, 0x6d3},
  {0x6d5, 0x6d5}, {0x6e5, 0x6e6}, {0x6ee, 0x6ef}, {0x6fa, 0x6fc}, {0x6ff, 0x6ff}, {0x710, 0x710},
  {0x712, 0x72f}, {0x74d, 0x7a5}, {0x7b1, 0x7b1}, {0x7ca, 0x7ea}, {0x7f4, 0x7f5}, {0x7fa, 0x7fa},
  {0x800, 0x815}, {0x81a, 0x81a}, {0x824, 0x824}, {0x828, 0x828}, {0x840, 0x858}, {0x860, 0x86a},
  {0x870, 0x887}, {0x889, 0x88e}, {0x8a0, 0x8c9}, {0x904, 0x939}, {0x93d, 0x93d}, {0x950, 0x950},
  {0x958, 0x961}, {0x971, 0x980}, {0x985, 0x98c}, {0x98f, 0x990}, {0x993, 0x9a8}, {0x9aa, 0x9b0},
  {0x9b2, 0x9b2}, {0x9b6, 0x9b9}, {0x9bd, 0x9bd}, {0x9ce, 0x9ce}, {0x9dc, 0x9dd}, {0x9df, 0x9e1},
  {0x9f0, 0x9f1}, {0x9fc, 0x9fc}, {0xa05, 0xa0a}, {0xa0f, 0xa10}, {0xa13, 0xa28}, {0xa2a, 0xa30},
  {0xa32, 0xa33}, {0xa35, 0xa36}, {0xa38, 0xa39}, {0xa59, 0xa5c}, {0xa5e, 0xa5e}, {0xa72, 0xa74},
  {0xa85, 0xa8d}, {0xa8f, 0xa91}, {0xa93, 0xaa8}, {0xaaa, 0xab0}, {0xab2, 0xab3}, {0xab5, 0xab9},
  {0xabd, 0xabd}, {0xad0, 0xad0}, {0xae0, 0xae1}, {0xaf9, 0xaf9}, {0xb05, 0xb0c}, {0xb0f, 0xb10},
  {0xb13, 0xb28}, {0xb2a, 0xb30}, {0xb32, 0xb33}, {0xb35, 0xb39}, {0xb3d, 0xb3d}, {0xb5c, 0xb5d},
  {0xb5f, 0xb61}, {0xb71, 0xb71}, {0xb83, 0xb83}, {0xb85, 0xb8a}, {0xb8e, 0xb90}, {0xb92, 0xb95},
  {0xb99, 0xb9a}, {0xb9c, 0xb9c}, {0xb9e, 0xb9f}, {0xba3, 0xba4}, {0xba8, 0xbaa}, {0xbae, 0xbb9},
  {0xbd0, 0xbd0}, {0xc05, 0xc0c}, {0xc0e, 0xc10}, {0xc12, 0xc28}, {0xc2a, 0xc39}, {0xc3d, 0xc3d},
  {0xc58, 0xc5a}, {0xc5d, 0xc5d}, {0xc60, 0xc61}, {0xc80, 0xc80}, {0xc85, 0xc8c}, {0xc8e, 0xc90},
  {0xc92, 0xca8}, {0xcaa, 0xcb3}, {0xcb5, 0xcb9}, {0xcbd, 0xcbd}, {0xcdd, 0xcde}, {0xce0, 0xce1},
  {0xcf1, 0xcf2}, {0xd04, 0xd0c}, {0xd0e, 0xd10}, {0xd12, 0xd3a}, {0xd3d, 0xd3d}, {0xd4e, 0xd4e},
  {0xd54, 0xd56}, {0xd5f, 0xd61}, {0xd7a, 0xd7f}, {0xd85, 0xd96}, {0xd9a, 0xdb1}, {0xdb3, 0xdbb},
  {0xdbd, 0xdbd}, {0xdc0, 0xdc6}, {0xe01, 0xe30}, {0xe32, 0xe33}, {0xe40, 0xe46}, {0xe81, 0xe82},
  {0xe84, 0xe84}, {0xe86, 0xe8a}, {0xe8c, 0xea3}, {0xea5, 0xea5}, {0xea7, 0xeb0}, {0xeb2, 0xeb3},
  {0xebd, 0xebd}, {0xec0, 0xec4}, {0xec6, 0xec6}, {0xedc, 0xedf}, {0xf00, 0xf00}, {0xf40, 0xf47},
  {0xf49, 0xf6c}, {0xf88, 0xf8c}, {0x1000, 0x102a}, {0x103f, 0x103f}, {0x1050, 0x1055}, {0x105a, 0x105d},
  {0x1061, 0x1061}, {0x1065, 0x1066}, {0x106e, 0x1070}, {0x1075, 0x1081}, {0x108e, 0x108e}, {0x10a0, 0x10c5},
  {0x10c7, 0x10c7}, {0x10cd, 0x10cd}, {0x10d0, 0x10fa}, {0x10fc, 0x1248}, {0x124a, 0x124d}, {0x1250, 0x1256},
  {0x1258, 0x1258}, {0x125a, 0x125d}, {0x1260, 0x1288}, {0x128a, 0x128d}, {0x1290, 0x12b0}, {0x12b2, 0x12b5},
  {0x12b8, 0x12be}, {0x12c0, 0x12c0}, {0x12c2, 0x12c5}, {0x12c8, 0x12d6}, {0x12d8, 0x1310}, {0x1312, 0x1315},
  {0x1318, 0x135a}, {0x1380, 0x138f}, {0x13a0, 0x13f5}, {0x13f8, 0x13fd}, {0x1401, 0x166c}, {0x166f, 0x167f},
  {0x1681, 0x169a}, {0x16a0, 0x16ea}, {0x16f1, 0x16f8}, {0x1700, 0x1711}, {0x171f, 0x1731}, {0x1740, 0x1751},
  {0x1760, 0x176c}, {0x176e, 0x1770}, {0x1780, 0x17b3}, {0x17d7, 0x17d7}, {0x17dc, 0x17dc}, {0x1820, 0x1878},
  {0x1880, 0x1884}, {0x1887, 0x18a8}, {0x18aa, 0x18aa}, {0x18b0, 0x18f5}, {0x1900, 0x191e}, {0x1950, 0x196d},
  {0x1970, 0x1974}, {0x1980, 0x19ab}, {0x19b0, 0x19c9}, {0x1a00, 0x1a16}, {0x1a20, 0x1a54}, {0x1aa7, 0x1aa7},
  {0x1b05, 0x1b33}, {0x1b45, 0x1b4c}, {0x1b83, 0x1ba0}, {0x1bae, 0x1baf}, {0x1bba, 0x1be5}, {0x1c00, 0x1c23},
  {0x1c4d, 0x1c4f}, {0x1c5a, 0x1c7d}, {0x1c80, 0x1c8a}, {0x1c90, 0x1cba}, {0x1cbd, 0x1cbf}, {0x1ce9, 0x1cec},
  {0x1cee, 0x1cf3}, {0x1cf5, 0x1cf6}, {0x1cfa, 0x1cfa}, {0x1d00, 0x1dbf}, {0x1e00, 0x1f15}, {0x1f18, 0x1f1d},
  {0x1f20, 0x1f45}, {0x1f48, 0x1f4d}, {0x1f50, 0x1f57}, {0x1f59, 0x1f59}, {0x1f5b, 0x1f5b}, {0x1f5d, 0x1f5d},
  {0x1f5f, 0x1f7d}, {0x1f80, 0x1fb4}, {0x1fb6, 0x1fbc}, {0x1fbe, 0x1fbe}, {0x1fc2, 0x1fc4}, {0x1fc6, 0x1fcc},
  {0x1fd0, 0x1fd3}, {0x1fd6, 0x1fdb}, {0x1fe0, 0x1fec}, {0x1ff2, 0x1ff4}, {0x1ff6, 0x1ffc}, {0x2071, 0x2071},
  {0x207f, 0x207f}, {0x2090, 0x209c}, {0x2102, 0x2102}, {0x2107, 0x2107}, {0x210a, 0x2113}, {0x2115, 0x2115},
  {0x2119, 0x211d}, {0x2124, 0x2124}, {0x2126, 0x2126}, {0x2128, 0x2128}, {0x212a, 0x212d}, {0x212f, 0x2139},
  {0x213c, 0x213f}, {0x2145, 0x2149}, {0x214e, 0x214e}, {0x2183, 0x2184}, {0x2c00, 0x2ce4}, {0x2ceb, 0x2cee},
  {0x2cf2, 0x2cf3}, {0x2d00, 0x2d25}, {0x2d27, 0x2d27}, {0x2d2d, 0x2d2d}, {0x2d30, 0x2d67}, {0x2d6f, 0x2d6f},
  {0x2d80, 0x2d96}, {0x2da0, 0x2da6}, {0x2da8, 0x2dae}, {0x2db0, 0x2db6}, {0x2db8, 0x2dbe}, {0x2dc0, 0x2dc6},
  {0x2dc8, 0x2dce}, {0x2dd0, 0x2dd6}, {0x2dd8, 0x2dde}, {0x2e2f, 0x2e2f}, {0x3005, 0x3006}, {0x3031, 0x3035},
  {0x303b, 0x303c}, {0x3041, 0x3096}, {0x309d, 0x309f}, {0x30a1, 0x30fa}, {0x30fc, 0x30ff}, {0x3105, 0x312f},
  {0x3131, 0x318e}, {0x31a0, 0x31bf}, {0x31f0, 0x31ff}, {0x3400, 0x4dbf}, {0x4e00, 0xa48c}, {0xa4d0, 0xa4fd},
  {0xa500, 0xa60c}, {0xa610, 0xa61f}, {0xa62a, 0xa62b}, {0xa640, 0xa66e}, {0xa67f, 0xa69d}, {0xa6a0, 0xa6e5},
  {0xa717, 0xa71f}, {0xa722, 0xa788}, {0xa78b, 0xa7cd}, {0xa7d0, 0xa7d1}, {0xa7d3, 0xa7d3}, {0xa7d5, 0xa7dc},
  {0xa7f2, 0xa801}, {0xa803, 0xa805}, {0xa807, 0xa80a}, {0xa80c, 0xa822}, {0xa840, 0xa873}, {0xa882, 0xa8b3},
  {0xa8f2, 0xa8f7}, {0xa8fb, 0xa8fb}, {0xa8fd, 0xa8fe}, {0xa90a, 0xa925}, {0xa930, 0xa946}, {0xa960, 0xa97c},
  {0xa984, 0xa9b2}, {0xa9cf, 0xa9cf}, {0xa9e0, 0xa9e4}, {0xa9e6, 0xa9ef}, {0xa9fa, 0xa9fe}, {0xaa00, 0xaa28},
  {0xaa40, 0xaa42}, {0xaa44, 0xaa4b}, {0xaa60, 0xaa76}, {0xaa7a, 0xaa7a}, {0xaa7e, 0xaaaf}, {0xaab1, 0xaab1},
  {0xaab5, 0xaab6}, {0xaab9, 0xaabd}, {0xaac0, 0xaac0}, {0xaac2, 0xaac2}, {0xaadb, 0xaadd}, {0xaae0, 0xaaea},
  {0xaaf2, 0xaaf4}, {0xab01, 0xab06}, {0xab09, 0xab0e}, {0xab11, 0xab16}, {0xab20, 0xab26}, {0xab28, 0xab2e},
  {0xab30, 0xab5a}, {0xab5c, 0xab69}, {0xab70, 0xabe2}, {0xac00, 0xd7a3}, {0xd7b0, 0xd7c6}, {0xd7cb, 0xd7fb},
  {0xf900, 0xfa6d}, {0xfa70, 0xfad9}, {0xfb00, 0xfb06}, {0xfb13, 0xfb17}, {0xfb1d, 0xfb1d}, {0xfb1f, 0xfb28},
  {0xfb2a, 0xfb36}, {0xfb38, 0xfb3c}, {0xfb3e, 0xfb3e}, {0xfb40, 0xfb41}, {0xfb43, 0xfb44}, {0xfb46, 0xfbb1},
  {0xfbd3, 0xfd3d}, {0xfd50, 0xfd8f}, {0xfd92, 0xfdc7}, {0xfdf0, 0xfdfb}, {0xfe70, 0xfe74}, {0xfe76, 0xfefc},
  {0xff21, 0xff3a}, {0xff41, 0xff5a}, {0xff66, 0xffbe}, {0xffc2, 0xffc7}, {0xffca, 0xffcf}, {0xffd2, 0xffd7},
  {0xffda, 0xffdc}, {0x10000, 0x1000b}, {0x1000d, 0x10026}, {0x10028, 0x1003a}, {0x1003c, 0x1003d},
  {0x1003f, 0x1004d}, {0x10050, 0x1005d}, {0x10080, 0x100fa}, {0x10280, 0x1029c}, {0x102a0, 0x102d0},
  {0x10300, 0x1031f}, {0x1032d, 0x10340}, {0x10342, 0x10349}, {0x10350, 0x10375}, {0x10380, 0x1039d},
  {0x103a0, 0x103c3}, {0x103c8, 0x103cf}, {0x10400, 0x1049d}, {0x104b0, 0x104d3}, {0x104d8, 0x104fb},
  {0x10500, 0x10527}, {0x10530, 0x10563}, {0x10570, 0x1057a}, {0x1057c, 0x1058a}, {0x1058c, 0x10592},
  {0x10594, 0x10595}, {0x10597, 0x105a1}, {0x105a3, 0x105b1}, {0x105b3, 0x105b9}, {0x105bb, 0x105bc},
  {0x105c0, 0x105f3}, {0x10600, 0x10736}, {0x10740, 0x10755}, {0x10760, 0x10767}, {0x10780, 0x10785},
  {0x10787, 0x107b0}, {0x107b2, 0x107ba}, {0x10800, 0x10805}, {0x10808, 0x10808}, {0x1080a, 0x10835},
  {0x10837, 0x10838}, {0x1083c, 0x1083c}, {0x1083f, 0x10855}, {0x10860, 0x10876}, {0x10880, 0x1089e},
  {0x108e0, 0x108f2}, {0x108f4, 0x108f5}, {0x10900, 0x10915}, {0x10920, 0x10939}, {0x10980, 0x109b7},
  {0x109be, 0x109bf}, {0x10a00, 0x10a00}, {0x10a10, 0x10a13}, {0x10a15, 0x10a17}, {0x10a19, 0x10a35},
  {0x10a60, 0x10a7c}, {0x10a80, 0x10a9c}, {0x10ac0, 0x10ac7}, {0x10ac9, 0x10ae4}, {0x10b00, 0x10b35},
  {0x10b40, 0x10b55}, {0x10b60, 0x10b72}, {0x10b80, 0x10b91}, {0x10c00, 0x10c48}, {0x10c80, 0x10cb2},
  {0x10cc0, 0x10cf2}, {0x10d00, 0x10d23}, {0x10d4a, 0x10d65}, {0x10d6f, 0x10d85}, {0x10e80, 0x10ea9},
  {0x10eb0, 0x10eb1}, {0x10ec2, 0x10ec4}, {0x10f00, 0x10f1c}, {0x10f27, 0x10f27}, {0x10f30, 0x10f45},
  {0x10f70, 0x10f81}, {0x10fb0, 0x10fc4}, {0x10fe0, 0x10ff6}, {0x11003, 0x11037}, {0x11071, 0x11072},
  {0x11075, 0x11075}, {0x11083, 0x110af}, {0x110d0, 0x110e8}, {0x11103, 0x11126}, {0x11144, 0x11144},
  {0x11147, 0x11147}, {0x11150, 0x11172}, {0x11176, 0x11176}, {0x11183, 0x111b2}, {0x111c1, 0x111c4},
  {0x111da, 0x111da}, {0x111dc, 0x111dc}, {0x11200, 0x11211}, {0x11213, 0x1122b}, {0x1123f, 0x11240},
  {0x11280, 0x11286}, {0x11288, 0x11288}, {0x1128a, 0x1128d}, {0x1128f, 0x1129d}, {0x1129f, 0x112a8},
  {0x112b0, 0x112de}, {0x11305, 0x1130c}, {0x1130f, 0x11310}, {0x11313, 0x11328}, {0x1132a, 0x11330},
  {0x11332, 0x11333}, {0x11335, 0x11339}, {0x1133d, 0x1133d}, {0x11350, 0x11350}, {0x1135d, 0x11361},
  {0x11380, 0x11389}, {0x1138b, 0x1138b}, {0x1138e, 0x1138e}, {0x11390, 0x113b5}, {0x113b7, 0x113b7},
  {0x113d1, 0x113d1}, {0x113d3, 0x113d3}, {0x11400, 0x11434}, {0x11447, 0x1144a}, {0x1145f, 0x11461},
  {0x11480, 0x114af}, {0x114c4, 0x114c5}, {0x114c7, 0x114c7}, {0x11580, 0x115ae}, {0x115d8, 0x115db},
  {0x11600, 0x1162f}, {0x11644, 0x11644}, {0x11680, 0x116aa}, {0x116b8, 0x116b8}, {0x11700, 0x1171a},
  {0x11740, 0x11746}, {0x11800, 0x1182b}, {0x118a0, 0x118df}, {0x118ff, 0x11906}, {0x11909, 0x11909},
  {0x1190c, 0x11913}, {0x11915, 0x11916}, {0x11918, 0x1192f}, {0x1193f, 0x1193f}, {0x11941, 0x11941},
  {0x119a0, 0x119a7}, {0x119aa, 0x119d0}, {0x119e1, 0x119e1}, {0x119e3, 0x119e3}, {0x11a00, 0x11a00},
  {0x11a0b, 0x11a32}, {0x11a3a, 0x11a3a}, {0x11a50, 0x11a50}, {0x11a5c, 0x11a89}, {0x11a9d, 0x11a9d},
  {0x11ab0, 0x11af8}, {0x11bc0, 0x11be0}, {0x11c00, 0x11c08}, {0x11c0a, 0x11c2e}, {0x11c40, 0x11c40},
  {0x11c72, 0x11c8f}, {0x11d00, 0x11d06}, {0x11d08, 0x11d09}, {0x11d0b, 0x11d30}, {0x11d46, 0x11d46},
  {0x11d60, 0x11d65}, {0x11d67, 0x11d68}, {0x11d6a, 0x11d89}, {0x11d98, 0x11d98}, {0x11ee0, 0x11ef2},
  {0x11f02, 0x11f02}, {0x11f04, 0x11f10}, {0x11f12, 0x11f33}, {0x11fb0, 0x11fb0}, {0x12000, 0x12399},
  {0x12480, 0x12543}, {0x12f90, 0x12ff0}, {0x13000, 0x1342f}, {0x13441, 0x13446}, {0x13460, 0x143fa},
  {0x14400, 0x14646}, {0x16100, 0x1611d}, {0x16800, 0x16a38}, {0x16a40, 0x16a5e}, {0x16a70, 0x16abe},
  {0x16ad0, 0x16aed}, {0x16b00, 0x16b2f}, {0x16b40, 0x16b43}, {0x16b63, 0x16b77}, {0x16b7d, 0x16b8f},
  {0x16d40, 0x16d6c}, {0x16e40, 0x16e7f}, {0x16f00, 0x16f4a}, {0x16f50, 0x16f50}, {0x16f93, 0x16f9f},
  {0x16fe0, 0x16fe1}, {0x16fe3, 0x16fe3}, {0x17000, 0x187f7}, {0x18800, 0x18cd5}, {0x18cff, 0x18d08},
  {0x1aff0, 0x1aff3}, {0x1aff5, 0x1affb}, {0x1affd, 0x1affe}, {0x1b000, 0x1b122}, {0x1b132, 0x1b132},
  {0x1b150, 0x1b152}, {0x1b155, 0x1b155}, {0x1b164, 0x1b167}, {0x1b170, 0x1b2fb}, {0x1bc00, 0x1bc6a},
  {0x1bc70, 0x1bc7c}, {0x1bc80, 0x1bc88}, {0x1bc90, 0x1bc99}, {0x1d400, 0x1d454}, {0x1d456, 0x1d49c},
  {0x1d49e, 0x1d49f}, {0x1d4a2, 0x1d4a2}, {0x1d4a5, 0x1d4a6}, {0x1d4a9, 0x1d4ac}, {0x1d4ae, 0x1d4b9},
  {0x1d4bb, 0x1d4bb}, {0x1d4bd, 0x1d4c3}, {0x1d4c5, 0x1d505}, {0x1d507, 0x1d50a}, {0x1d50d, 0x1d514},
  {0x1d516, 0x1d51c}, {0x1d51e, 0x1d539}, {0x1d53b, 0x1d53e}, {0x1d540, 0x1d544}, {0x1d546, 0x1d546},
  {0x1d54a, 0x1d550}, {0x1d552, 0x1d6a5}, {0x1d6a8, 0x1d6c0}, {0x1d6c2, 0x1d6da}, {0x1d6dc, 0x1d6fa},
  {0x1d6fc, 0x1d714}, {0x1d716, 0x1d734}, {0x1d736, 0x1d74e}, {0x1d750, 0x1d76e}, {0x1d770, 0x1d788},
  {0x1d78a, 0x1d7a8}, {0x1d7aa, 0x1d7c2}, {0x1d7c4, 0x1d7cb}, {0x1df00, 0x1df1e}, {0x1df25, 0x1df2a},
  {0x1e030, 0x1e06d}, {0x1e100, 0x1e12c}, {0x1e137, 0x1e13d}, {0x1e14e, 0x1e14e}, {0x1e290, 0x1e2ad},
  {0x1e2c0, 0x1e2eb}, {0x1e4d0, 0x1e4eb}, {0x1e5d0, 0x1e5ed}, {0x1e5f0, 0x1e5f0}, {0x1e7e0, 0x1e7e6},
  {0x1e7e8, 0x1e7eb}, {0x1e7ed, 0x1e7ee}, {0x1e7f0, 0x1e7fe}, {0x1e800, 0x1e8c4}, {0x1e900, 0x1e943},
  {0x1e94b, 0x1e94b}, {0x1ee00, 0x1ee03}, {0x1ee05, 0x1ee1f}, {0x1ee21, 0x1ee22}, {0x1ee24, 0x1ee24},
  {0x1ee27, 0x1ee27}, {0x1ee29, 0x1ee32}, {0x1ee34, 0x1ee37}, {0x1ee39, 0x1ee39}, {0x1ee3b, 0x1ee3b},
  {0x1ee42, 0x1ee42}, {0x1ee47, 0x1ee47}, {0x1ee49, 0x1ee49}, {0x1ee4b, 0x1ee4b}, {0x1ee4d, 0x1ee4f},
  {0x1ee51, 0x1ee52}, {0x1ee54, 0x1ee54}, {0x1ee57, 0x1ee57}, {0x1ee59, 0x1ee59}, {0x1ee5b, 0x1ee5b},
  {0x1ee5d, 0x1ee5d}, {0x1ee5f, 0x1ee5f}, {0x1ee61, 0x1ee62}, {0x1ee64, 0x1ee64}, {0x1ee67, 0x1ee6a},
  {0x1ee6c, 0x1ee72}, {0x1ee74, 0x1ee77}, {0x1ee79, 0x1ee7c}, {0x1ee7e, 0x1ee7e}, {0x1ee80, 0x1ee89},
  {0x1ee8b, 0x1ee9b}, {0x1eea1, 0x1eea3}, {0x1eea5, 0x1eea9}, {0x1eeab, 0x1eebb}, {0x20000, 0x2a6df},
  {0x2a700, 0x2b739}, {0x2b740, 0x2b81d}, {0x2b820, 0x2cea1}, {0x2ceb0, 0x2ebe0}, {0x2ebf0, 0x2ee5d},
  {0x2f800, 0x2fa1d}, {0x30000, 0x3134a}, {0x31350, 0x323af},
};

/** The code of the letter at s, and how many bytes it takes in UTF-8. */
static uint32_t decode_letter(const unsigned char *s, int *bytes) {
  if (s[0] < 0x80) { *bytes = 1; return s[0]; }
  if ((s[0] & 0xE0) == 0xC0) { *bytes = 2; return ((s[0] & 0x1F) << 6) | (s[1] & 0x3F); }
  if ((s[0] & 0xF0) == 0xE0) { *bytes = 3; return ((s[0] & 0x0F) << 12) | ((s[1] & 0x3F) << 6) | (s[2] & 0x3F); }
  *bytes = 4;
  return ((s[0] & 0x07) << 18) | ((s[1] & 0x3F) << 12) | ((s[2] & 0x3F) << 6) | (s[3] & 0x3F);
}

/** Is this code a letter of some language? (a search in the ranges, which are in order) */
static int is_unicode_letter(uint32_t c) {
  size_t lo = 0, hi = sizeof LETTER_RANGES / sizeof LETTER_RANGES[0];
  while (lo < hi) {
    size_t mid = (lo + hi) / 2;
    if (c < LETTER_RANGES[mid][0]) hi = mid;
    else if (c > LETTER_RANGES[mid][1]) lo = mid + 1;
    else return 1;
  }
  return 0;
}

/** c is a letter: a letter, or a text made only of letters (not empty). */
V pg_text_is_letter(V text) {
  const unsigned char *s = (const unsigned char *)str(text);
  if (!*s) return from_num(0);
  while (*s) {
    int n;
    if (!is_unicode_letter(decode_letter(s, &n))) return from_num(0);
    s += n;
  }
  return from_num(1);
}

/** c is a digit: a digit 0 to 9, or a text made only of them (not empty). */
V pg_text_is_digit(V text) {
  const char *s = str(text);
  if (!*s) return from_num(0);
  for (; *s; s++) if (*s < '0' || *s > '9') return from_num(0);
  return from_num(1);
}

// ---------- actions (v1.1) ----------

/** The environment of an action: the copies of the variables it reads (scanned by the collector). */
V pg_env_new(V count) { return from_ptr(calloc((size_t)count ? (size_t)count : 1, sizeof(V))); }


// ---------- several kinds of actions, sorting by a rule (v1.2) ----------

/** f(3) where f can hold several kinds of actions: the version for its number (word 0 of its block). */
V pg_callable_dispatch(V action, V table, V count, V ctx) {
  int64_t id = *(const int64_t *)(uintptr_t)action;
  const V *pairs = (const V *)(uintptr_t)table;
  for (int64_t i = 0; i < (int64_t)count; i++) if ((int64_t)pairs[2 * i] == id) return pairs[2 * i + 1];
  fail(ctx, "%s holds an unknown action", ctx_name(ctx));
  return 0;
}

static const V *keys_items;
static int64_t keys_kind, keys_descending;
static int keys_compare(const void *x, const void *y) {
  int c = compare(keys_items[(int64_t)*(const V *)x], keys_items[(int64_t)*(const V *)y], keys_kind);
  return keys_descending ? -c : c;
}

/** The order of the items, by their keys (stable: equal keys keep their order). */
static V *order_by_keys(V keys, V kind, V descending, int64_t n) {
  V *index = malloc(sizeof(V) * (size_t)(n ? n : 1));
  for (int64_t i = 0; i < n; i++) index[i] = (V)i;
  keys_items = arr(keys)->items;
  keys_kind = (int64_t)kind;
  keys_descending = (int64_t)descending;
  stable_sort(index, n, keys_compare);
  return index;
}

V pg_array_sorted_by_keys(V a, V keys, V kind, V descending) {
  int64_t n = arr(a)->length;
  V *index = order_by_keys(keys, kind, descending, n);
  PgArray *out = new_array(n);
  for (int64_t i = 0; i < n; i++) push(out, arr(a)->items[(int64_t)index[i]]);
  return from_ptr(out);
}

void pg_array_sort_by_keys(V a, V keys, V kind, V descending) {
  V sorted = pg_array_sorted_by_keys(a, keys, kind, descending);
  memcpy(arr(a)->items, arr(sorted)->items, sizeof(V) * (size_t)arr(a)->length);
}

/** top 3 of people by rule (biggest = 1) / bottom: one item when count < 0, otherwise an array. */
V pg_array_top_by_keys(V a, V keys, V count, V biggest, V kind, V ctx) {
  int64_t n = arr(a)->length;
  if (num(count) < 0 && n == 0) fail(ctx, "%s is empty", ctx_name(ctx));
  V sorted = pg_array_sorted_by_keys(a, keys, kind, biggest);
  if (num(count) < 0) return arr(sorted)->items[0];
  int64_t c = (int64_t)num(count);
  if (c > n) c = n;
  PgArray *out = new_array(c);
  for (int64_t i = 0; i < c; i++) push(out, arr(sorted)->items[i]);
  return from_ptr(out);
}


// ---------- tasks (v1.4) ----------
// One thread: the tasks take turns. A task runs until it waits (wait, wait until, wait for); then the
// program, or another task, goes on. Each task has its own stack; switch_stack goes from one to another.

#define JOB_STACK (512 * 1024)

/** Keeps the callee-saved registers on the current stack, then goes on with the other stack. */
static void __attribute__((naked, noinline)) switch_stack(void **save, void *load) {
  __asm__ volatile(
      "pushq %rbp\n\t"
      "pushq %rbx\n\t"
      "pushq %r12\n\t"
      "pushq %r13\n\t"
      "pushq %r14\n\t"
      "pushq %r15\n\t"
      "movq %rsp, (%rdi)\n\t"
      "movq %rsi, %rsp\n\t"
      "popq %r15\n\t"
      "popq %r14\n\t"
      "popq %r13\n\t"
      "popq %r12\n\t"
      "popq %rbx\n\t"
      "popq %rbp\n\t"
      "ret\n\t");
}

/** A task goes back to the main program (the scheduler), until it is resumed. */
static void job_yield(void) { switch_stack(&current_job->sp, main_sp); }

static void job_wait(double wake) {
  current_job->wake = wake;
  job_yield();
}

/** The first run of a task, on its own stack: its action, then it is over. */
static void job_start(void) {
  PgJob *j = current_job;
  j->result = j->entry(j->env);
  j->state = 1;
  job_yield();
  abort(); // a task that is over is never resumed
}

/** in_background to_do … end */
V pg_task_new(V entry, V env) {
  PgJob *j = calloc(1, sizeof(PgJob));
  j->stack = (malloc)(JOB_STACK);
  if (!j->stack) { fputs("Error: not enough memory for a task\n", stderr); exit(1); }
  uintptr_t top = ((uintptr_t)j->stack + JOB_STACK) & ~(uintptr_t)15;
  V *frame = (V *)(top - 16 - 6 * 8); // six registers, then where switch_stack "returns": job_start
  memset(frame, 0, 6 * 8);
  frame[6] = (V)(uintptr_t)job_start;
  j->sp = frame;
  j->stack_top = (char *)top;
  j->entry = (V (*)(V))(uintptr_t)entry;
  j->env = env;
  j->wake = 0; // ready: it starts as soon as the program waits
  if (jobs_count == jobs_capacity) {
    jobs_capacity = jobs_capacity ? jobs_capacity * 2 : 8;
    jobs = realloc(jobs, sizeof(PgJob *) * (size_t)jobs_capacity);
  }
  jobs[jobs_count++] = j;
  return from_ptr(j);
}

static void job_release(PgJob *j) {
  if (j->stack) {
    (free)(j->stack);
    j->stack = NULL;
  }
}

/** The main program lets one task run, until it waits or ends. */
static void run_job(PgJob *j) {
  void *saved_handlers = handlers;
  int64_t saved_depth = running_depth;
  handlers = j->handlers;
  running_depth = j->running_depth;
  current_job = j;
  switch_stack(&main_sp, j->sp);
  current_job = NULL;
  j->handlers = handlers;
  j->running_depth = running_depth;
  handlers = saved_handlers;
  running_depth = saved_depth;
  if (j->state == 1) job_release(j);
}

/** Runs the tasks and the timers that are due now; says if something ran. */
static int scheduler_step(void) {
  int ran = 0;
  double now = clock_now();
  for (int64_t i = 0; i < jobs_count; i++) {
    PgJob *j = jobs[i];
    if (j->state == 0 && j->wake <= now) {
      run_job(j);
      ran = 1;
    }
  }
  PgTask *t = next_timer();
  if (t && t->due <= clock_now()) {
    fire(t);
    ran = 1;
  }
  return ran;
}

/** When the next task or timer is due (INFINITY: nothing will ever run). */
static double next_event(void) {
  double next = INFINITY;
  for (int64_t i = 0; i < jobs_count; i++) if (jobs[i]->state == 0 && jobs[i]->wake < next) next = jobs[i]->wake;
  PgTask *t = next_timer();
  if (t && t->due < next) next = t->due;
  return next;
}

/** wait for t: lets everything run until t is over, then gives its result. */
V pg_task_wait(V task, V ctx) {
  PgJob *j = (PgJob *)(uintptr_t)task;
  if (j == current_job) fail(ctx, "a task cannot wait for itself");
  while (j->state == 0 || j->state == 3) {
    if (current_job) {
      job_wait(clock_now());
      continue;
    }
    if (scheduler_step()) continue;
    double next = next_event();
    if (next == INFINITY) fail(ctx, "%s is paused: it can never end (resume it first)", ctx_name(ctx));
    sleep_for(next - clock_now());
  }
  if (j->state == 2) fail(ctx, "%s was stopped: it has no result", ctx_name(ctx));
  return j->result;
}

V pg_task_done(V task) { return from_num(((PgJob *)(uintptr_t)task)->state == 1 ? 1 : 0); }

void pg_job_pause(V task) {
  PgJob *j = (PgJob *)(uintptr_t)task;
  if (j->state == 0) j->state = 3;
}

void pg_job_resume(V task) {
  PgJob *j = (PgJob *)(uintptr_t)task;
  if (j->state == 3) {
    j->state = 0;
    j->wake = clock_now();
  }
}

void pg_job_stop(V task) {
  PgJob *j = (PgJob *)(uintptr_t)task;
  if (j->state == 1 || j->state == 2) return;
  j->state = 2;
  if (j != current_job) job_release(j);
}
