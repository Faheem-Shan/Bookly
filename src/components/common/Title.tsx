interface TitleProps {
  title1?: string;
  titleStyles?: string;
  title1Styles?: string;
  paraStyles?: string;
  para?: string;
}

const Title = ({ title1, titleStyles, title1Styles, paraStyles, para }: TitleProps) => {
  return (
    <div className={titleStyles}>
      <h3 className={`${title1Styles} h3 capitalize`}>
        {title1}
      </h3>
      <p className={`${paraStyles} text-gray-700 max-w-md mt-2`}>
        {/* If 'para' is not provided, it uses the default description */}
        {para ? para : "Discover books that spark curiosity, deliver quality, and bring inspiration to your everyday reading"}
      </p>
    </div>
  );
};

export default Title;
