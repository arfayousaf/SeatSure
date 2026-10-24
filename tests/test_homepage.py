import os
import unittest
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC


BASE_URL = os.getenv("SEATSURE_URL", "http://localhost:5173")


class SeatSureHomepageTest(unittest.TestCase):
    def setUp(self):
        options = webdriver.ChromeOptions()
        options.add_argument("--headless=new")
        options.add_argument("--no-sandbox")
        options.add_argument("--disable-dev-shm-usage")
        self.driver = webdriver.Chrome(options=options)
        self.driver.set_window_size(1440, 1000)

    def tearDown(self):
        if hasattr(self, "driver"):
            self.driver.quit()

    def test_homepage_and_movie_catalogue(self):
        self.driver.get(BASE_URL)
        wait = WebDriverWait(self.driver, 15)
        heading = wait.until(
            EC.visibility_of_element_located((By.XPATH, "//h2[contains(., 'Now showing')]"))
        )
        self.assertTrue(heading.is_displayed())
        wait.until(EC.visibility_of_element_located((By.CSS_SELECTOR, ".movie-card")))
        self.assertIn("SeatSure", self.driver.title)


if __name__ == "__main__":
    unittest.main(verbosity=2)
