"""SeatSure Selenium tests.

Run:  python -u tests/test_selenium.py
Optional environment variables:
  SEATSURE_URL  site to test      (default http://localhost:8080)
  HEADLESS      true = no window  (default false)
"""
import os
import time
import unittest

from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

BASE_URL = os.getenv("SEATSURE_URL", "http://localhost:8080")
HEADLESS = os.getenv("HEADLESS", "false").lower() == "true"


class SeatSureTests(unittest.TestCase):
    def setUp(self):
        options = webdriver.ChromeOptions()
        options.add_argument("--window-size=1440,1000")
        if HEADLESS:
            options.add_argument("--headless=new")
            options.add_argument("--no-sandbox")
            options.add_argument("--disable-dev-shm-usage")
        self.driver = webdriver.Chrome(options=options)
        self.addCleanup(self.driver.quit)
        self.wait = WebDriverWait(self.driver, 20)
        self.driver.get(BASE_URL)

    def visible(self, css):
        return self.wait.until(
            EC.visibility_of_element_located((By.CSS_SELECTOR, css)))

    def click(self, css):
        self.wait.until(EC.element_to_be_clickable((By.CSS_SELECTOR, css))).click()

    def test_01_homepage_loads(self):
        """Homepage opens and shows movies."""
        self.assertIn("SeatSure", self.driver.title)
        self.visible(".movie-card")
        cards = self.driver.find_elements(By.CSS_SELECTOR, ".movie-card")
        self.assertGreater(len(cards), 0)

    def test_02_frontend_reaches_backend(self):
        """The badge says connected only after /api/movies answers."""
        self.visible(".api-status.online")

    def test_03_search_without_match(self):
        """Searching for a film that does not exist shows a message."""
        self.visible(".movie-card")
        self.visible(".movie-search-input").send_keys("zzzz-no-such-film")
        self.wait.until(EC.visibility_of_element_located(
            (By.XPATH, "//*[contains(text(), 'No films match that search')]")))
        self.assertEqual(
            self.driver.find_elements(By.CSS_SELECTOR, ".movie-card"), [])

    def test_04_wrong_login_is_rejected(self):
        """A wrong email and password shows an error."""
        self.click(".sign-in-button")
        self.visible(".auth-form input[type='email']").send_keys("nobody@example.com")
        self.visible(".auth-form input[type='password']").send_keys("WrongPassword123")
        self.click(".auth-form button[type='submit']")
        self.assertIn("Invalid email or password", self.visible(".error-panel").text)
        self.assertEqual(
            self.driver.find_elements(By.CSS_SELECTOR, ".user-chip"), [])

    def test_05_signup_saves_user_and_logs_in(self):
        """Signing up writes to the database and logs the user in."""
        self.click(".sign-in-button")
        self.click(".auth-switch .text-button")
        self.visible(".auth-form input[type='text']").send_keys("Selenium User")
        self.visible(".auth-form input[type='email']").send_keys(
            f"selenium-{time.time_ns()}@example.com")
        self.visible(".auth-form input[type='password']").send_keys("SeleniumTest123")
        self.click(".auth-form button[type='submit']")
        self.assertTrue(self.visible(".user-chip").is_displayed())


if __name__ == "__main__":
    print("Testing:", BASE_URL)
    unittest.main(verbosity=2)