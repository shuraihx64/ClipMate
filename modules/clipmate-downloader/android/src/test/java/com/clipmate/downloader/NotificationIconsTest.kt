package com.clipmate.downloader

import org.junit.Assert.assertEquals
import org.junit.Test

class NotificationIconsTest {
  @Test
  fun `results map to tick cross and exclamation`() {
    assertEquals(NotificationIcons.SUCCESS, NotificationIcons.forResult("success"))
    assertEquals(NotificationIcons.ERROR, NotificationIcons.forResult("error"))
    assertEquals(NotificationIcons.WARNING, NotificationIcons.forResult("warning"))
  }

  @Test
  fun `status spellings are accepted for posted results`() {
    assertEquals(NotificationIcons.SUCCESS, NotificationIcons.forResult("completed"))
    assertEquals(NotificationIcons.ERROR, NotificationIcons.forResult("failed"))
    assertEquals(NotificationIcons.WARNING, NotificationIcons.forResult("cancelled"))
  }

  @Test
  fun `active progress keeps the ClipMate mark`() {
    for (status in listOf("queued", "extracting", "downloading", "merging", "finalizing")) {
      assertEquals(NotificationIcons.LOGO, NotificationIcons.forStatus(status))
    }
  }

  @Test
  fun `terminal progress statuses reuse the result icons`() {
    assertEquals(NotificationIcons.SUCCESS, NotificationIcons.forStatus("completed"))
    assertEquals(NotificationIcons.ERROR, NotificationIcons.forStatus("failed"))
    assertEquals(NotificationIcons.WARNING, NotificationIcons.forStatus("paused"))
  }

  @Test
  fun `unknown kinds fall back to the ClipMate mark`() {
    assertEquals(NotificationIcons.LOGO, NotificationIcons.forResult("something-new"))
    assertEquals(NotificationIcons.LOGO, NotificationIcons.forStatus("something-new"))
  }
}
