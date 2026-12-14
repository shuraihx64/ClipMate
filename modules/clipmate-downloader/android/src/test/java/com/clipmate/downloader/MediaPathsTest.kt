package com.clipmate.downloader

import org.junit.Assert.assertEquals
import org.junit.Test

class MediaPathsTest {
  @Test
  fun `default video folder uses Downloads ClipMate Video`() {
    assertEquals("Download/ClipMate/Video", MediaPaths.relativePath("Downloads/ClipMate", audioOnly = false))
    assertEquals("Download/ClipMate/Video", MediaPaths.relativePath("", audioOnly = false))
    assertEquals("Download/ClipMate/Video", MediaPaths.relativePath("  / ", audioOnly = false))
    // Old default is migrated.
    assertEquals("Download/ClipMate/Video", MediaPaths.relativePath("Movies/ClipMate", audioOnly = false))
  }

  @Test
  fun `default audio folder uses Downloads ClipMate Audio`() {
    assertEquals("Download/ClipMate/Audio", MediaPaths.relativePath("Downloads/ClipMate", audioOnly = true))
    assertEquals("Download/ClipMate/Audio", MediaPaths.relativePath("", audioOnly = true))
    // Old default is migrated.
    assertEquals("Download/ClipMate/Audio", MediaPaths.relativePath("Movies/ClipMate", audioOnly = true))
  }

  @Test
  fun `custom video subfolder is preserved or mapped`() {
    assertEquals("Movies/MyVideos", MediaPaths.relativePath("/Movies/MyVideos/", audioOnly = false))
    assertEquals("Downloads/MyFolder/Video", MediaPaths.relativePath("Downloads/MyFolder/Audio", audioOnly = false))
  }

  @Test
  fun `custom audio subfolder is preserved or mapped`() {
    assertEquals("Downloads/MyFolder/Audio", MediaPaths.relativePath("Downloads/MyFolder/Video", audioOnly = true))
    assertEquals("Downloads/MyFolder/Audio", MediaPaths.relativePath("Downloads/MyFolder/Audio", audioOnly = true))
  }

  @Test
  fun `audio remaps a non-audio custom folder under Music`() {
    assertEquals("Music/Trips", MediaPaths.audioRelativePath("Movies/Trips"))
  }

  @Test
  fun `audio keeps an allowed custom folder`() {
    // A ClipMate base inside an allowed collection gets an Audio subfolder.
    assertEquals("Music/ClipMate/Audio", MediaPaths.audioRelativePath("Music/ClipMate"))
    assertEquals("Podcasts/ClipMate/Audio", MediaPaths.audioRelativePath("Podcasts/ClipMate"))
    assertEquals("Music/ClipMate/Audio", MediaPaths.audioRelativePath("Music"))
  }

  @Test
  fun `audio canonicalises folder case`() {
    assertEquals("music/ClipMate/Audio", MediaPaths.audioRelativePath("music/ClipMate"))
  }

  @Test
  fun `audio mime never claims a video type`() {
    assertEquals("audio/webm", MediaPaths.mimeFor("webm", audioOnly = true))
    assertEquals("audio/mp4", MediaPaths.mimeFor("m4a", audioOnly = true))
    assertEquals("audio/mpeg", MediaPaths.mimeFor("mp3", audioOnly = true))
    assertEquals("audio/ogg", MediaPaths.mimeFor("opus", audioOnly = true))
  }

  @Test
  fun `video mime is unchanged`() {
    assertEquals("video/webm", MediaPaths.mimeFor("webm", audioOnly = false))
    assertEquals("video/x-matroska", MediaPaths.mimeFor("mkv", audioOnly = false))
    assertEquals("video/mp4", MediaPaths.mimeFor("mp4", audioOnly = false))
    assertEquals("video/mp4", MediaPaths.mimeFor("", audioOnly = false))
  }

  @Test
  fun `custom picked folder gets ClipMate Video and Audio subfolders`() {
    assertEquals("Documents/ClipMate/Video", MediaPaths.relativePath("Documents/ClipMate", audioOnly = false))
    assertEquals("Documents/ClipMate/Audio", MediaPaths.relativePath("Documents/ClipMate", audioOnly = true))
    assertEquals("DCIM/ClipMate/Video", MediaPaths.relativePath("DCIM/ClipMate", audioOnly = false))
    assertEquals("DCIM/ClipMate/Audio", MediaPaths.relativePath("DCIM/ClipMate", audioOnly = true))
  }

  @Test
  fun `downloads paths are detected case-insensitively`() {
    assertEquals(true, MediaPaths.isDownloadsPath("Download/ClipMate/Video"))
    assertEquals(true, MediaPaths.isDownloadsPath("Download/ClipMate/Audio"))
    assertEquals(true, MediaPaths.isDownloadsPath("downloads/custom"))
    assertEquals(false, MediaPaths.isDownloadsPath("Movies/ClipMate"))
    assertEquals(false, MediaPaths.isDownloadsPath("Music/ClipMate"))
  }
}
