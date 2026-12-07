/* Reusable decoder for exact original JPEG bytes. No crop and no color-profile stripping. */
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <string.h>
#include <setjmp.h>
#include <jpeglib.h>
#include <lcms2.h>

#define MAX_EDGE 16384u
#define MAX_PIXELS 160000000u
#define MAX_ENCODED (128u * 1024u * 1024u)
#define MAX_INPUT_PROFILE (1024u * 1024u)

struct decoder {
    struct jpeg_decompress_struct jpeg;
    struct jpeg_error_mgr errors;
    jmp_buf jump;
    int warnings;
    JOCTET *icc;
    unsigned int icc_size;
    cmsHPROFILE from, to;
    cmsHTRANSFORM transform;
    uint8_t *pixels;
};

/* The single synchronous caller consumes the previous output before another decode. */
static uint8_t *view;
static unsigned output_width, output_height, divisor;

void cull_clear(void) {
    free(view);
    view = NULL;
    output_width = output_height = divisor = 0;
}
unsigned cull_width(void) { return output_width; }
unsigned cull_height(void) { return output_height; }
unsigned cull_divisor(void) { return divisor; }
uint8_t *cull_pixels(void) { return view; }

static void jpeg_abort_request(j_common_ptr common) {
    struct decoder *job = common->client_data;
    longjmp(job->jump, 1);
}

static void jpeg_message(j_common_ptr common, int level) {
    struct decoder *job = common->client_data;
    if (level < 0) job->warnings = 1;
}

static void finish_job(struct decoder *job) {
    if (job->jpeg.mem) jpeg_destroy_decompress(&job->jpeg);
    if (job->transform) cmsDeleteTransform(job->transform);
    if (job->from) cmsCloseProfile(job->from);
    if (job->to) cmsCloseProfile(job->to);
    free(job->icc);
    free(job->pixels);
    free(job);
}

static int icc_convert_setup(struct decoder *job) {
    int embedded = 0;
    /* Detect a malformed ICC fragment set rather than silently treating it as sRGB. */
    for (jpeg_saved_marker_ptr mark = job->jpeg.marker_list; mark; mark = mark->next) {
        if (mark->marker == JPEG_APP0 + 2 && mark->data_length >= 12 && memcmp(mark->data, "ICC_PROFILE\0", 12) == 0)
            embedded = 1;
    }
    if (!embedded) return 1;
    if (!jpeg_read_icc_profile(&job->jpeg, &job->icc, &job->icc_size) || job->icc_size > MAX_INPUT_PROFILE) return 0;
    job->from = cmsOpenProfileFromMem(job->icc, job->icc_size);
    if (!job->from || cmsGetColorSpace(job->from) != cmsSigRgbData) return 0;
    job->to = cmsCreate_sRGBProfile();
    if (!job->to) return 0;
    job->transform = cmsCreateTransform(job->from, TYPE_RGBA_8, job->to, TYPE_RGBA_8,
                                        INTENT_RELATIVE_COLORIMETRIC, cmsFLAGS_COPY_ALPHA);
    return job->transform != NULL;
}

/* 0 ok, 1 decode/resource failure, 2 unsupported precision/colorspace/ICC. */
int cull_decode(const uint8_t *encoded, size_t length, unsigned side) {
    cull_clear();
    if (!encoded || length < 4 || length > MAX_ENCODED || !side || side > 1024u) return 1;
    struct decoder *job = calloc(1, sizeof(*job));
    if (!job) return 1;
    if (setjmp(job->jump)) { finish_job(job); return 1; }
    struct jpeg_decompress_struct *j = &job->jpeg;
    j->err = jpeg_std_error(&job->errors);
    j->err->error_exit = jpeg_abort_request;
    j->err->emit_message = jpeg_message;
    j->client_data = job;
    jpeg_create_decompress(j);
    /* An image at the configured pixel cap in progressive mode can have ~480 MB of coefficients. */
    j->mem->max_memory_to_use = 512L * 1024L * 1024L;
    jpeg_mem_src(j, encoded, (unsigned long)length);
    jpeg_save_markers(j, JPEG_APP0 + 2, 0xffff);
    if (jpeg_read_header(j, TRUE) != JPEG_HEADER_OK) { finish_job(job); return 1; }
    const unsigned w = j->image_width, h = j->image_height;
    if (!w || !h || w > MAX_EDGE || h > MAX_EDGE || (uint64_t)w*h > MAX_PIXELS) { finish_job(job); return 1; }
    if (j->data_precision != 8 || (j->jpeg_color_space != JCS_RGB && j->jpeg_color_space != JCS_GRAYSCALE && j->jpeg_color_space != JCS_YCbCr)
            || !icc_convert_setup(job)) { finish_job(job); return 2; }
    const unsigned max_edge = w > h ? w : h;
    // Use the smallest conventional DCT raster still >= 2x model long edge; never crop, never subsample by skipping scans.
    unsigned scale = 8;
    while (scale > 1 && (max_edge + scale - 1) / scale < 2 * side) scale /= 2;
    j->scale_num = 1;
    j->scale_denom = scale;
    j->dct_method = JDCT_ISLOW;
    j->out_color_space = JCS_EXT_RGBA;
    if (!jpeg_start_decompress(j) || j->output_components != 4) { finish_job(job); return 1; }
    const size_t stride = (size_t)j->output_width * 4;
    job->pixels = malloc(stride * j->output_height);
    if (!job->pixels) { finish_job(job); return 1; }
    while (j->output_scanline < j->output_height) {
        JSAMPROW line = job->pixels + stride * j->output_scanline;
        if (jpeg_read_scanlines(j, &line, 1) != 1) { finish_job(job); return 1; }
        if (job->transform) cmsDoTransform(job->transform, line, line, j->output_width);
    }
    if (!jpeg_finish_decompress(j) || job->warnings) { finish_job(job); return 1; }
    output_width = j->output_width;
    output_height = j->output_height;
    divisor = scale;
    view = job->pixels;
    job->pixels = NULL;
    finish_job(job);
    return 0;
}
