import CtaBand from './components/CtaBand';
import Experiences from './components/Experiences';
import Footer from './components/Footer';
import Header from './components/Header';
import Hero from './components/Hero';
import Rooms from './components/Rooms';
import Story from './components/Story';

export default function App() {
  return (
    <>
      <Header />
      <main>
        <Hero />
        <Rooms />
        <Experiences />
        <Story />
        <CtaBand />
      </main>
      <Footer />
    </>
  );
}
